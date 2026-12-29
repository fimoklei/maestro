import { execFile } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdir, mkdtemp, readFile, symlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { promisify } from "node:util";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { removeGitTempTree } from "../helpers/git-fixture";
import { nodeApp } from "../helpers/node-app";
import { preparedTree } from "../helpers/prepared-tree";

const run = promisify(execFile);

const manifest = (name: string, body: string) =>
  `---\nname: ${name}\ndescription: Test first.\n---\n\n${body}\n`;

const RELEASED = manifest("tdd", "Red.");
const EDITED = manifest("tdd", "Red, green.");
const STEPS = "One.\nTwo.\n";
const IMAGE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 13, 10, 26, 10, 0, 13, 10]);

type Files = Record<string, string | Buffer>;

const mapText = (files: Files, change: (text: string) => string): Files =>
  Object.fromEntries(
    Object.entries(files).map(([path, content]) => [
      path,
      typeof content === "string" ? change(content) : content,
    ]),
  );

const inCrlf = (files: Files) =>
  mapText(files, (text) => text.replaceAll("\n", "\r\n"));

const inCrlfButTheLastLine = (files: Files) =>
  mapText(files, (text) =>
    text.replaceAll("\n", "\r\n").replace(/\r\n$/, "\n"),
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

describe("a Harness clone and copies in CRLF or LF", {
  timeout: 60_000,
}, () => {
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

  const RELEASE = { "SKILL.md": RELEASED, "steps.md": "One.\n" };
  const MAIN = { "SKILL.md": EDITED, "steps.md": STEPS, "logo.png": IMAGE };
  const EDIT = { ...MAIN, "steps.md": "One.\nThree.\n" };
  const ONE_LINE = ["1\t1\t.apm/skills/tdd/steps.md"];

  it("contains CRLF text and an unchanged binary file with core.autocrlf=true", async () => {
    await releaseThenEditToMain();

    expect(await readFile(join(skillIn(clone), "steps.md"), "utf8")).toBe(
      "One.\r\nTwo.\r\n",
    );
    expect(await readFile(join(skillIn(clone), "logo.png"))).toEqual(IMAGE);
  });

  it("offers no import of a copy equal to main", async () => {
    await releaseThenEditToMain();
    await deployToRepo(RELEASE, MAIN);

    expect(await offeredForImport()).toEqual([]);
  });

  it("reads a Repository's copy equal to main as edits in the Harness", async () => {
    await releaseThenEditToMain();
    await deployToRepo(RELEASE, MAIN);

    expect(await repoState()).toEqual([["tdd", "edits-in-harness"]]);
  });

  it("reads a Global copy equal to main as edits in the Harness", async () => {
    await releaseThenEditToMain();
    await deployToGlobal(RELEASE, MAIN);

    expect(await readCopy("/api/deploy-state/global")).toEqual([
      ["tdd", "edits-in-harness"],
    ]);
  });

  it("finds nothing to carry back in a folder equal to main", async () => {
    await releaseThenEditToMain();

    expect(await importVerdict(MAIN)).toEqual(["nothing-to-carry-back"]);
  });

  it.each<[string, Files]>([
    ["text", { "steps.md": "One.\nThree.\n" }],
    [
      "CRLF bytes in a binary file",
      { "logo.png": Buffer.from([0x89, 0x50, 0x4e, 0x47, 10, 26, 10, 0, 10]) },
    ],
  ])("offers a copy with changed %s", async (_, change) => {
    await releaseThenEditToMain();
    await deployToRepo(RELEASE, { ...MAIN, ...change });

    expect(await repoState()).toEqual([["tdd", "local-edits"]]);
    expect(await offeredForImport()).toMatchObject([
      { name: "tdd", refusal: null },
    ]);
    expect(await importVerdict({ ...MAIN, ...change })).toEqual([null]);
  });

  it("offers a copy with one changed byte in a binary file", async () => {
    await releaseThenEditToMain();
    const image = Buffer.from(IMAGE);
    image[0] = 0x90;
    await deployToRepo(RELEASE, { ...MAIN, "logo.png": image });

    expect(await offeredForImport()).toMatchObject([
      { name: "tdd", refusal: null },
    ]);
    expect(await importVerdict({ ...MAIN, "logo.png": image })).toEqual([null]);
  });

  it.each(["steps.md", "SKILL.md"])(
    "finds nothing to carry back where %s is Latin-1 and equal to main",
    async (path) => {
      const latin1 = Buffer.from(
        `${manifest("tdd", "Red, green.")}Caf\xe9.\n`,
        "latin1",
      );
      await releaseThenEdit(RELEASE, { ...MAIN, [path]: latin1 });

      expect(await importVerdict({ ...MAIN, [path]: latin1 })).toEqual([
        "nothing-to-carry-back",
      ]);
    },
  );

  describe.each<[string, "true" | "false", (files: Files) => Files]>([
    ["a copy in CRLF beside a clone in LF", "false", inCrlf],
    [
      "a copy in CRLF with one line in LF beside a clone in CRLF",
      "true",
      inCrlfButTheLastLine,
    ],
  ])("%s", (_, cloned, written) => {
    beforeEach(async () => {
      autocrlf = cloned;
      await releaseThenEdit(RELEASE, MAIN);
    });

    it("reads as edits in the Harness in a Repository", async () => {
      await deployToRepo(RELEASE, written(MAIN));

      expect(await repoState()).toEqual([["tdd", "edits-in-harness"]]);
    });

    it("reads as edits in the Harness on Global", async () => {
      await deployToGlobal(RELEASE, written(MAIN));

      expect(await readCopy("/api/deploy-state/global")).toEqual([
        ["tdd", "edits-in-harness"],
      ]);
    });

    it("is not offered by Import local edits", async () => {
      await deployToRepo(RELEASE, written(MAIN));

      expect(await offeredForImport()).toEqual([]);
    });

    it("has nothing to carry back in Import skills", async () => {
      expect(await importVerdict(written(MAIN))).toEqual([
        "nothing-to-carry-back",
      ]);
    });

    it.each<[string, Files]>([
      ["text", { "steps.md": "One.\nThree.\n" }],
      [
        "bytes in a file with a NUL byte",
        {
          "logo.png": Buffer.from([0x89, 0x50, 0x4e, 0x47, 10, 26, 10, 0, 10]),
        },
      ],
    ])("is offered with changed %s", async (_, change) => {
      const edited = written({ ...MAIN, ...change });
      await deployToRepo(RELEASE, edited);

      expect(await repoState()).toEqual([["tdd", "local-edits"]]);
      expect(await offeredForImport()).toMatchObject([
        { name: "tdd", refusal: null },
      ]);
      expect(await importVerdict(edited)).toEqual([null]);
    });
  });

  it.each<[string, Files]>([
    ["with the same ignored file", { "notes.log": "Mine.\n" }],
    ["without the ignored file", {}],
  ])("finds no edit in a copy equal to main %s", async (_, beside) => {
    await writeFiles(source, { ".gitignore": "*.log\n" });
    await releaseThenEdit(RELEASE, MAIN);
    await writeFiles(skillIn(clone), { "notes.log": "Mine.\n" });
    const copy = { ...MAIN, ...beside };
    await deployToRepo(RELEASE, copy);

    expect(await repoState()).toEqual([["tdd", "edits-in-harness"]]);
    expect(await offeredForImport()).toEqual([]);
    expect(await importVerdict(copy)).toEqual(["nothing-to-carry-back"]);
  });

  it("offers a copy with LF where git stores CRLF", async () => {
    const stored = { ...MAIN, "steps.md": "One.\r\nTwo.\r\n" };
    await releaseThenEdit(RELEASE, stored);
    await deployToRepo(RELEASE, MAIN);

    expect(await repoState()).toEqual([["tdd", "local-edits"]]);
    expect(await offeredForImport()).toMatchObject([
      { name: "tdd", refusal: null },
    ]);
    expect(await importVerdict(MAIN)).toEqual([null]);
  });

  it("imports a real edit without a change to the line endings git stores", async () => {
    await releaseThenEditToMain();
    const edited = { ...MAIN, "steps.md": "One.\nThree.\n" };
    await deployToRepo(RELEASE, edited);

    const imported = await post(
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
    expect(await imported.json()).toEqual({
      outcomes: [{ name: "tdd", refusal: null }],
    });

    await git(clone, "add", "-A");
    expect(await git(clone, "diff", "--cached", "--numstat")).toBe(
      "1\t1\t.apm/skills/tdd/steps.md\n",
    );
    expect(await git(clone, "show", ":.apm/skills/tdd/steps.md")).toBe(
      "One.\nThree.\n",
    );
    expect(await repoState()).toEqual([["tdd", "edits-in-harness"]]);
  });

  describe("the import of a copy in CRLF", () => {
    beforeEach(() => {
      autocrlf = "false";
    });

    it("changes only the edited line through Import local edits", async () => {
      await releaseThenEdit(RELEASE, MAIN);
      await deployToRepo(RELEASE, inCrlf(EDIT));

      expect(await importLocalEdits()).toEqual([
        { name: "tdd", refusal: null },
      ]);
      expect(await changedLines()).toEqual(ONE_LINE);
      expect(await readFile(join(skillIn(clone), "logo.png"))).toEqual(IMAGE);
      expect(await repoState()).toEqual([["tdd", "edits-in-harness"]]);
      expect(await offeredForImport()).toEqual([]);
    });

    it("changes only the edited line through Import skills", async () => {
      await releaseThenEdit(RELEASE, MAIN);

      expect(await importSkills(inCrlf(EDIT))).toMatchObject([
        { name: "tdd", refusal: null, replaces: true },
      ]);
      expect(await changedLines()).toEqual(ONE_LINE);
    });

    it("stores a new skill in LF", async () => {
      await releaseThenEdit(RELEASE, MAIN);
      const added = { "SKILL.md": manifest("review", "Read."), "a.md": STEPS };

      expect(
        await importSkills({ ...inCrlf(added), "logo.png": IMAGE }, "review"),
      ).toMatchObject([{ name: "review", refusal: null, replaces: false }]);
      const landed = skillIn(clone, "review");
      expect(await readFile(join(landed, "SKILL.md"), "utf8")).toBe(
        added["SKILL.md"],
      );
      expect(await readFile(join(landed, "a.md"), "utf8")).toBe(STEPS);
      expect(await readFile(join(landed, "logo.png"))).toEqual(IMAGE);
    });

    it("leaves no edit behind where it adds a file git ignores", async () => {
      await writeFiles(source, { ".gitignore": "*.log\n" });
      await releaseThenEdit(RELEASE, MAIN);
      await deployToRepo(RELEASE, inCrlf({ ...EDIT, "notes.log": "Mine.\n" }));

      expect(await importLocalEdits()).toEqual([
        { name: "tdd", refusal: null },
      ]);
      expect(await repoState()).toEqual([["tdd", "edits-in-harness"]]);
      expect(await offeredForImport()).toEqual([]);
    });

    it("changes only the edited line in a clone that names no default branch", async () => {
      await releaseThenEdit(RELEASE, MAIN);
      await git(clone, "remote", "set-head", "origin", "--delete");

      expect(await importSkills(inCrlf(EDIT))).toMatchObject([
        { name: "tdd", refusal: null, replaces: true },
      ]);
      expect(await changedLines()).toEqual(ONE_LINE);
    });

    it("changes only the edited line where the Harness skill contains a link", async () => {
      await writeFiles(source, { ".gitignore": "linked\n" });
      await releaseThenEdit(RELEASE, MAIN);
      await mkdir(join(base, "elsewhere"));
      await symlink(
        join(base, "elsewhere"),
        join(skillIn(clone), "linked"),
        "junction",
      );

      expect(await importSkills(inCrlf(EDIT))).toMatchObject([
        { name: "tdd", refusal: null, replaces: true },
      ]);
      expect(await changedLines()).toEqual(ONE_LINE);
    });

    it("changes only the edited line of a file git stores with CRLF", async () => {
      await releaseThenEdit(RELEASE, {
        ...MAIN,
        "steps.md": "One.\r\nTwo.\r\n",
      });
      await deployToRepo(RELEASE, inCrlf(EDIT));

      expect(await importLocalEdits()).toEqual([
        { name: "tdd", refusal: null },
      ]);
      expect(await changedLines()).toEqual(ONE_LINE);
      expect(await git(clone, "show", ":.apm/skills/tdd/steps.md")).toBe(
        "One.\r\nThree.\r\n",
      );
    });
  });

  describe("two tools with a copy each", () => {
    const CLAUDE = expect.stringMatching(/(^|\/)\.claude\/skills\/tdd$/);
    const AGENTS = expect.stringMatching(/(^|\/)\.agents\/skills\/tdd$/);

    const deployTwo = async (claude: Files, agents: Files) => {
      await writeFiles(join(repo, ".claude", "skills", "tdd"), claude);
      await writeFiles(join(repo, ".agents", "skills", "tdd"), agents);
      await writeFile(
        join(repo, "apm.lock.yaml"),
        lockfile(RELEASE, [".claude", ".agents"]),
      );
    };

    it.each<[string, "true" | "false", Files, Files]>([
      ["LF and CRLF beside a clone in LF", "false", EDIT, inCrlf(EDIT)],
      ["CRLF and LF beside a clone in LF", "false", inCrlf(EDIT), EDIT],
      ["LF and CRLF beside a clone in CRLF", "true", EDIT, inCrlf(EDIT)],
    ])(
      "imports the same edit in %s without a folder question",
      async (_, cloned, claude, agents) => {
        autocrlf = cloned;
        await releaseThenEdit(RELEASE, MAIN);
        await deployTwo(claude, agents);

        expect(await offeredForImport()).toEqual([
          { name: "tdd", refusal: null, undoesNewerSince: "v1.0.0" },
        ]);
        expect(await importLocalEdits()).toEqual([
          { name: "tdd", refusal: null },
        ]);
        expect(await changedLines()).toEqual(ONE_LINE);
        expect(await repoState()).toEqual([["tdd", "edits-in-harness"]]);
        expect(await offeredForImport()).toEqual([]);
      },
    );

    it("asks for no folder between copies that differ only in the name Import writes", async () => {
      autocrlf = "false";
      await releaseThenEdit(RELEASE, MAIN);
      await deployTwo(EDIT, {
        ...EDIT,
        "SKILL.md": manifest("other", "Red, green."),
      });

      expect(await importLocalEdits()).toEqual([
        { name: "tdd", refusal: null },
      ]);
      expect(await changedLines()).toEqual(ONE_LINE);
    });

    it.each<[string, Files, Files, Files]>([
      [
        "in LF and CRLF of a file git stores with CRLF",
        { ...MAIN, "steps.md": "One.\r\nTwo.\r\n" },
        EDIT,
        inCrlf(EDIT),
      ],
      [
        "with different text",
        MAIN,
        EDIT,
        inCrlf({ ...EDIT, "steps.md": "One.\nFour.\n" }),
      ],
    ])(
      "asks for a folder between copies %s",
      async (_, stored, claude, agents) => {
        autocrlf = "false";
        await releaseThenEdit(RELEASE, stored);
        await deployTwo(claude, agents);

        expect(await offeredForImport()).toMatchObject([
          { name: "tdd", refusal: null, folders: [CLAUDE, AGENTS] },
        ]);
      },
    );
  });
});
