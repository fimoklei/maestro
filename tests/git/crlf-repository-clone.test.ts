import { execFile } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync } from "node:fs";
import {
  mkdir,
  mkdtemp,
  readdir,
  readFile,
  rm,
  writeFile,
} from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { promisify } from "node:util";
import type { ApmDriverPort, DeployTarget } from "@maestro/core";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { removeGitTempTree } from "../helpers/git-fixture";
import { nodeApp } from "../helpers/node-app";
import { preparedTree } from "../helpers/prepared-tree";

const run = promisify(execFile);

type Files = Record<string, string | Buffer>;

const TOOL_FOLDERS = [".claude", ".agents"];
const IMAGE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 10, 26, 10, 0, 10]);

const skill = (name: string, body: string): Files => ({
  "SKILL.md": `---\nname: ${name}\ndescription: Test first.\n---\n\n${body}\n`,
  "logo.png": IMAGE,
});

const FIRST: Record<string, Files> = {
  plan: skill("plan", "Think."),
  tdd: skill("tdd", "Red."),
};
const SECOND: Record<string, Files> = {
  plan: skill("plan", "Think twice."),
  tdd: skill("tdd", "Red, green."),
};
const RELEASES: Record<string, Record<string, Files>> = {
  "v1.0.0": FIRST,
  "v1.1.0": SECOND,
};

const inCrlf = (content: string | Buffer) =>
  Buffer.from(
    content.toString("latin1").replaceAll(/\r?\n/g, "\r\n"),
    "latin1",
  );

const sha = (content: string | Buffer) =>
  `sha256:${createHash("sha256").update(content).digest("hex")}`;

const git = async (cwd: string, ...args: string[]) =>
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

const writeFiles = async (folder: string, files: Files) => {
  for (const [path, content] of Object.entries(files)) {
    await mkdir(dirname(join(folder, path)), { recursive: true });
    await writeFile(join(folder, path), content);
  }
};

const copiesOf = (skills: Record<string, Files>): Files =>
  Object.fromEntries(
    TOOL_FOLDERS.flatMap((folder) =>
      Object.entries(skills).flatMap(([name, files]) =>
        Object.entries(files).map(([path, content]) => [
          `${folder}/skills/${name}/${path}`,
          content,
        ]),
      ),
    ),
  );

const lockfile = (release: string, copies: Files) =>
  [
    "lockfile_version: '1'",
    "dependencies:",
    "- repo_url: acme/harness",
    "  name: harness",
    "  host: github.com",
    `  resolved_ref: ${release}`,
    "  package_type: apm_package",
    "  deployed_files:",
    ...Object.keys(copies).map((path) => `  - ${path}`),
    "  deployed_file_hashes:",
    ...Object.entries(copies).map(
      ([path, content]) => `    ${path}: ${sha(content)}`,
    ),
    "",
  ].join("\n");

const manifest = (release: string, skills: readonly string[]) =>
  [
    "name: consumer",
    "version: 1.0.0",
    "dependencies:",
    "  apm:",
    "    - git: acme/harness",
    `      ref: ${release}`,
    "      skills:",
    ...skills.map((name) => `        - ${name}`),
    "  mcp: []",
    "",
  ].join("\n");

describe("a deployed copy that git checked out with CRLF", {
  timeout: 60_000,
}, () => {
  let base: string;
  let harness: string;
  let repo: string;
  let app: ReturnType<typeof nodeApp>;
  let refusesInstall: boolean;

  const installed = (release: string, names: string[]): Files => {
    const copies = copiesOf(
      Object.fromEntries(
        names.map((name) => [name, RELEASES[release]?.[name] ?? {}]),
      ),
    );
    return {
      ...copies,
      "apm.lock.yaml": lockfile(release, copies),
      "apm.yml": manifest(release, names),
    };
  };

  const recordedIn = async (root: string, lock: string) =>
    [
      ...(await readFile(join(root, lock), "utf8")).matchAll(
        /^ {4}(\S+): (sha256:\S+)\r?$/gm,
      ),
    ].map(([, path = "", hash = ""]) => ({ path, hash }));

  const apm: ApmDriverPort = {
    resolveLatestTag: async () => ({ ok: true, tag: "v1.1.0" }),
    checkOutdated: async () => ({ ok: false }),
    removeSkill: async () => ({ ok: false }),
    deploySkill: async ({ target, ref, skills = [] }) => {
      const global = target.kind === "global";
      const root = global ? base : target.repoPath;
      const lock = global ? ".apm/apm.lock.yaml" : "apm.lock.yaml";
      const recorded = await recordedIn(root, lock);
      const rewritten = recorded.filter(({ path }) =>
        skills.some((name) => path.includes(`/skills/${name}/`)),
      );
      for (const { path, hash } of rewritten) {
        const file = join(root, path);
        if (existsSync(file) && sha(await readFile(file)) !== hash) {
          return { ok: false, reason: "failed" };
        }
      }
      if (refusesInstall) return { ok: false, reason: "failed" };
      for (const { path } of recorded) {
        await rm(dirname(join(root, path)), { recursive: true, force: true });
      }
      const files = installed(ref.split("#")[1] ?? "", [...skills]);
      await writeFiles(
        root,
        Object.fromEntries(
          Object.entries(files).map(([path, content]) => [
            global && path.startsWith("apm.") ? `.apm/${path}` : path,
            content,
          ]),
        ),
      );
      return { ok: true };
    },
  };

  const prepare = preparedTree();

  beforeEach(async () => {
    base = await mkdtemp(join(tmpdir(), "maestro-crlf-repo-"));
    harness = join(base, "harness");
    repo = join(base, "app");
    refusesInstall = false;
    const origin = join(base, "app-origin");
    await prepare(base, async () => {
      for (const root of [harness, origin]) {
        await mkdir(root);
        await git(root, "init", "-q", "-b", "main");
        await git(root, "config", "core.autocrlf", "false");
      }
      for (const [release, skills] of Object.entries(RELEASES)) {
        for (const [name, files] of Object.entries(skills)) {
          await writeFiles(join(harness, ".apm", "skills", name), files);
        }
        await git(harness, "add", "-A");
        await git(harness, "commit", "-q", "-m", release);
        await git(
          harness,
          "update-ref",
          `refs/maestro/tags/${release}`,
          "HEAD",
        );
      }
      await git(
        harness,
        "remote",
        "add",
        "origin",
        "git@github.com:acme/harness.git",
      );
      await writeFiles(origin, installed("v1.0.0", ["plan", "tdd"]));
      await git(origin, "add", "-A");
      await git(origin, "commit", "-q", "-m", "deploy");
      await git(base, "clone", "-q", "-c", "core.autocrlf=true", origin, repo);
    });
    app = nodeApp(
      { HOME: base, MAESTRO_HOME: base, MAESTRO_INVENTORY_PATH: harness },
      { apm, toolPresence: { detectGlobalTools: async () => ["claude"] } },
    );
    expect((await post("/api/registry/repos", { path: repo })).status).toBe(
      201,
    );
  });

  afterEach(async () => {
    await removeGitTempTree(base);
  });

  const post = async (path: string, body: unknown) => {
    const response = await app.request(path, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    return {
      status: response.status,
      body: (await response.json()) as Record<string, unknown>,
    };
  };

  const repoTarget = (): DeployTarget => ({ kind: "repo", repoPath: repo });
  const copyIn = (root: string, folder: string, path = "SKILL.md") =>
    join(root, folder, "skills", "tdd", path);

  const deployToGlobal = async () => {
    const files = installed("v1.0.0", ["plan", "tdd"]);
    await writeFiles(
      base,
      Object.fromEntries(
        Object.entries(files).flatMap(([path, content]) =>
          path.startsWith("apm.")
            ? [[`.apm/${path}`, content]]
            : path.startsWith(".claude/")
              ? [[path, path.endsWith(".md") ? inCrlf(content) : content]]
              : [],
        ),
      ),
    );
  };

  const update = async (target: DeployTarget) => {
    const preflight = await post("/api/deploy/update/preflight", { target });
    expect(preflight.status).toBe(200);
    const { token } = preflight.body.preview as { token: string };
    return post("/api/deploy/update", { target, token });
  };

  const copiesShown = async (path: string) => {
    const response = await app.request(path);
    const { primitives } = (await response.json()) as {
      primitives: { name: string; copy?: string }[];
    };
    return Object.fromEntries(primitives.map(({ name, copy }) => [name, copy]));
  };

  const repoState = () =>
    copiesShown(`/api/deploy-state?repo=${encodeURIComponent(repo)}`);

  const offeredForImport = async () => {
    const { body } = await post("/api/deploy/import-local-edits/check", {
      target: repoTarget(),
    });
    return (body.skills as { name: string }[]).map(({ name }) => name);
  };

  const setAsideIn = async (root: string, folder: string) =>
    (await readdir(join(root, folder))).filter((name) => name !== "skills");

  it("contains CRLF text and an unchanged binary file", async () => {
    expect(await readFile(copyIn(repo, ".claude"))).toEqual(
      inCrlf(FIRST.tdd?.["SKILL.md"] ?? ""),
    );
    expect(await readFile(copyIn(repo, ".claude", "logo.png"))).toEqual(IMAGE);
  });

  it("shows no edits and is not offered by Import local edits", async () => {
    expect(Object.values(await repoState())).not.toContain("local-edits");
    expect(await offeredForImport()).toEqual([]);
  });

  it("is updated in a Repository without a question", async () => {
    expect((await update(repoTarget())).status).toBe(200);

    for (const folder of TOOL_FOLDERS) {
      expect(await readFile(copyIn(repo, folder), "utf8")).toBe(
        SECOND.tdd?.["SKILL.md"],
      );
      expect(await setAsideIn(repo, folder)).toEqual([]);
    }
  });

  it("is updated on Global without a question", async () => {
    await deployToGlobal();
    expect(
      Object.values(await copiesShown("/api/deploy-state/global")),
    ).not.toContain("local-edits");

    expect((await update({ kind: "global" })).status).toBe(200);

    expect(await readFile(copyIn(base, ".claude"), "utf8")).toBe(
      SECOND.tdd?.["SKILL.md"],
    );
    expect(await setAsideIn(base, ".claude")).toEqual([]);
  });

  it("is updated where it equals the new release and not its record", async () => {
    const { "SKILL.md": text = "" } = SECOND.tdd ?? {};
    await writeFile(copyIn(repo, ".claude"), inCrlf(text));

    expect((await update(repoTarget())).status).toBe(200);

    expect(await readFile(copyIn(repo, ".claude"), "utf8")).toBe(text);
  });

  it("does not hide that the other tool's edit is in the Harness", async () => {
    const edited = `${SECOND.tdd?.["SKILL.md"]}One more line.\n`;
    await writeFile(join(harness, ".apm", "skills", "tdd", "SKILL.md"), edited);
    await writeFile(copyIn(repo, ".claude"), edited);

    expect(await repoState()).toMatchObject({ tdd: "edits-in-harness" });
  });

  it("is put back as it was when the install fails", async () => {
    refusesInstall = true;

    expect(await update(repoTarget())).toMatchObject({
      status: 502,
      body: { error: "update-failed" },
    });

    for (const folder of TOOL_FOLDERS) {
      expect(await readFile(copyIn(repo, folder))).toEqual(
        inCrlf(FIRST.tdd?.["SKILL.md"] ?? ""),
      );
      expect(await setAsideIn(repo, folder)).toEqual([]);
    }
  });

  it("is removed without a warning about edits", async () => {
    const input = { type: "skill", name: "tdd", target: repoTarget() };
    const { body } = await post("/api/deploy/remove/preflight", input);
    expect(JSON.stringify(body)).not.toContain("local-edits");

    const removed = await post("/api/deploy/remove", {
      ...input,
      confirmedRemovalReceipt: body.receipt,
    });

    expect(removed.status).toBe(200);
    expect(existsSync(copyIn(repo, ".claude"))).toBe(false);
  });

  it.each<[string, string, Buffer]>([
    [
      "an edited line",
      "SKILL.md",
      inCrlf(`${FIRST.tdd?.["SKILL.md"]}One more line.\n`),
    ],
    ["CRLF in a file with a NUL byte", "logo.png", inCrlf(IMAGE)],
  ])("is still guarded with %s", async (_, path, content) => {
    await writeFile(copyIn(repo, ".claude", path), content);

    expect(await repoState()).toMatchObject({ tdd: "local-edits" });
    expect(await offeredForImport()).toEqual(["tdd"]);
    expect(await update(repoTarget())).toMatchObject({
      status: 409,
      body: { error: "deployed-diverged-from-lock" },
    });
    expect(await readFile(copyIn(repo, ".claude", path))).toEqual(content);
  });
});
