import { execFile } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdir, mkdtemp, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { promisify } from "node:util";
import { afterEach, beforeEach, expect } from "vitest";
import { removeGitTempTree } from "./git-fixture";
import { nodeApp } from "./node-app";
import { preparedTree } from "./prepared-tree";

const run = promisify(execFile);

export const manifest = (name: string, body: string) =>
  `---\nname: ${name}\ndescription: Test first.\n---\n\n${body}\n`;

const RELEASED = manifest("tdd", "Red.");
const EDITED = manifest("tdd", "Red, green.");
export const STEPS = "One.\nTwo.\n";
export const IMAGE = Buffer.from([
  0x89, 0x50, 0x4e, 0x47, 13, 10, 26, 10, 0, 13, 10,
]);

export type Files = Record<string, string | Buffer>;

const mapText = (files: Files, change: (text: string) => string): Files =>
  Object.fromEntries(
    Object.entries(files).map(([path, content]) => [
      path,
      typeof content === "string" ? change(content) : content,
    ]),
  );

export const inCrlf = (files: Files) =>
  mapText(files, (text) => text.replaceAll("\n", "\r\n"));

export const inCrlfButTheLastLine = (files: Files) =>
  mapText(files, (text) =>
    text.replaceAll("\n", "\r\n").replace(/\r\n$/, "\n"),
  );

const sha = (content: string | Buffer) =>
  `sha256:${createHash("sha256").update(content).digest("hex")}`;

export const git = async (cwd: string, ...args: string[]) =>
  (
    await run(
      "git",
      [
        "-c",
        "user.name=Fixture",
        "-c",
        "user.email=fixture@example.invalid",
        ...args,
      ],
      { cwd },
    )
  ).stdout;

export const writeFiles = async (folder: string, files: Files) => {
  for (const [path, content] of Object.entries(files)) {
    await mkdir(dirname(join(folder, path)), { recursive: true });
    await writeFile(join(folder, path), content);
  }
};

export const RELEASE = { "SKILL.md": RELEASED, "steps.md": "One.\n" };
export const MAIN = {
  "SKILL.md": EDITED,
  "steps.md": STEPS,
  "logo.png": IMAGE,
};
export const EDIT = { ...MAIN, "steps.md": "One.\nThree.\n" };
export const ONE_LINE = ["1\t1\t.apm/skills/tdd/steps.md"];

export function useCrlfHarness() {
  let base: string;
  let source: string;
  let clone: string;
  let repo: string;
  let app: ReturnType<typeof nodeApp> | undefined;
  let autocrlf: "true" | "false";

  const skillIn = (root: string, name = "tdd") =>
    join(root, ".apm", "skills", name);

  const prepare = preparedTree();

  beforeEach(async () => {
    base = await mkdtemp(join(tmpdir(), "maestro-crlf-clone-"));
    source = join(base, "source");
    clone = join(base, "harness");
    repo = join(base, "app");
    app = undefined;
    autocrlf = "true";
    await prepare(base, async () => {
      await mkdir(source);
      await mkdir(repo);
      await git(repo, "init", "-q");
      await git(source, "init", "-q", "-b", "main");
      await git(source, "config", "core.autocrlf", "false");
    });
  });

  afterEach(async () => {
    await removeGitTempTree(base);
  });

  const commit = async (message: string) => {
    await git(source, "add", "-A");
    await git(source, "commit", "-q", "-m", message);
  };

  const cloneHarness = async () => {
    await git(
      base,
      "clone",
      "-q",
      "-c",
      `core.autocrlf=${autocrlf}`,
      source,
      clone,
    );
    await git(
      clone,
      "remote",
      "set-url",
      "origin",
      "git@github.com:acme/harness.git",
    );
    await git(
      clone,
      "update-ref",
      "refs/maestro/tags/v1.0.0",
      "refs/tags/v1.0.0^{commit}",
    );
  };

  const releaseThenEdit = async (released: Files, edited: Files) => {
    await writeFiles(skillIn(source), released);
    await commit("release");
    await git(source, "tag", "v1.0.0");
    await writeFiles(skillIn(source), edited);
    await commit("edit");
    await cloneHarness();
  };

  const prepareMain = preparedTree();

  const releaseThenEditToMain = () =>
    prepareMain(base, () => releaseThenEdit(RELEASE, MAIN));

  const lockfile = (recorded: Files, folders: string[]) =>
    [
      "dependencies:",
      "- virtual_path: .apm/skills/tdd",
      "  resolved_ref: v1.0.0",
      "  package_type: claude_skill",
      "  host: github.com",
      "  repo_url: acme/harness",
      "  deployed_files:",
      ...folders.map((folder) => `  - ${folder}/skills/tdd`),
      "  deployed_file_hashes:",
      ...folders.flatMap((folder) =>
        Object.entries(recorded).map(
          ([path, content]) =>
            `    ${folder}/skills/tdd/${path}: '${sha(content)}'`,
        ),
      ),
      "",
    ].join("\n");

  const deployToRepo = async (recorded: Files, copy: Files) => {
    await writeFiles(join(repo, ".claude", "skills", "tdd"), copy);
    await writeFile(
      join(repo, "apm.lock.yaml"),
      lockfile(recorded, [".claude"]),
    );
  };

  const deployToGlobal = async (recorded: Files, copy: Files) => {
    await writeFiles(join(base, ".claude", "skills", "tdd"), copy);
    await writeFiles(join(base, ".apm"), {
      "apm.lock.yaml": lockfile(recorded, [".claude"]),
    });
  };

  const makeApp = async () => {
    if (app !== undefined) return app;
    app = nodeApp(
      { HOME: base, MAESTRO_HOME: base, MAESTRO_INVENTORY_PATH: clone },
      { toolPresence: { detectGlobalTools: async () => ["claude"] } },
    );
    expect(
      (await post(app, "/api/registry/repos", { path: repo })).status,
    ).toBe(201);
    return app;
  };

  const post = (app: ReturnType<typeof nodeApp>, path: string, body: unknown) =>
    app.request(path, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });

  const offeredForImport = async () => {
    const response = await post(
      await makeApp(),
      "/api/deploy/import-local-edits/check",
      { target: { kind: "repo", repoPath: repo } },
    );
    expect(response.status).toBe(200);
    return ((await response.json()) as { skills: unknown[] }).skills;
  };

  const importLocalEdits = async () => {
    const response = await post(
      await makeApp(),
      "/api/deploy/import-local-edits",
      {
        target: { kind: "repo", repoPath: repo },
        names: ["tdd"],
        undo: ["tdd"],
        replace: [],
        selected: [],
      },
    );
    return ((await response.json()) as { outcomes: unknown }).outcomes;
  };

  const importSkills = async (files: Files, name = "tdd") => {
    const folder = join(base, "picked");
    await writeFiles(join(folder, name), files);
    const response = await post(await makeApp(), "/api/harness/import/skills", {
      source: folder,
      entries: [{ entry: name, replace: true, replaceOwnChange: true }],
    });
    return ((await response.json()) as { outcomes: unknown }).outcomes;
  };

  const changedLines = async () => {
    await git(clone, "add", "-A");
    return (await git(clone, "diff", "--cached", "--numstat"))
      .trimEnd()
      .split("\n");
  };

  const readCopy = async (path: string) => {
    const response = await (await makeApp()).request(path);
    expect(response.status).toBe(200);
    const state = (await response.json()) as {
      primitives: { name: string; copy?: string }[];
    };
    return state.primitives.map(({ name, copy }) => [name, copy]);
  };

  const repoState = () =>
    readCopy(`/api/deploy-state?repo=${encodeURIComponent(repo)}`);

  const importVerdict = async (files: Files) => {
    const folder = join(base, "picked");
    await writeFiles(join(folder, "tdd"), files);
    const response = await post(
      await makeApp(),
      "/api/harness/import/skills/check",
      { source: folder },
    );
    const { folders } = (await response.json()) as {
      folders: { refusal: string | null }[];
    };
    return folders.map(({ refusal }) => refusal);
  };

  return {
    get base() {
      return base;
    },
    get source() {
      return source;
    },
    get clone() {
      return clone;
    },
    get repo() {
      return repo;
    },
    set autocrlf(value: "true" | "false") {
      autocrlf = value;
    },
    skillIn,
    commit,
    releaseThenEdit,
    releaseThenEditToMain,
    lockfile,
    deployToRepo,
    deployToGlobal,
    makeApp,
    post,
    offeredForImport,
    importLocalEdits,
    importSkills,
    changedLines,
    readCopy,
    repoState,
    importVerdict,
  };
}
