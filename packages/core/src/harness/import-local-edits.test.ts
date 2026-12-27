import { describe, expect, it } from "vitest";
import type { DeployedContentState } from "../deploy/deploy-skill";
import {
  inMemoryDeployedContent,
  type ToolCopyState,
} from "../deploy/deployed-content.fake";
import { DEFAULT_GLOBAL_LAYOUT } from "../deploy/global-layout.fake";
import { InFlightLocks } from "../deploy/in-flight-locks";
import { GlobalDeployStateReader } from "../deploy-state/deploy-state-reader";
import { openBytes } from "../filesystem/copy-tree-fs.fake";
import { InMemoryHarnessGit } from "./harness-git.fake";
import { ImportLocalEdits } from "./import-local-edits";
import { ImportSkill } from "./import-skill";

const ROOT = "/harness";
const REPO = "/work/app";
const HOME = "/home/me";
const APM_GLOBAL = `${HOME}/.apm`;
const HELD =
  "---\nname: code-review\ndescription: Reviews code.\n---\n\nOld.\n";
const EDITED =
  "---\nname: code-review\ndescription: Reviews code.\n---\n\nEdited.\n";

const entry = (name: string, provenance: string[]) => [
  `- virtual_path: .apm/skills/${name}`,
  "  resolved_ref: v1.0.0",
  "  package_type: claude_skill",
  ...provenance,
  "  deployed_files:",
  `  - .claude/skills/${name}`,
  `  - .claude/skills/${name}/SKILL.md`,
  `  - .agents/skills/${name}`,
  `  - .agents/skills/${name}/SKILL.md`,
];

const FROM_THIS_HARNESS = ["  host: github.com", "  repo_url: acme/harness"];

type Copy = DeployedContentState;

function target(
  overrides: {
    // `both`: the reading of both tools asked together, where it differs.
    copies?: Record<string, { claude?: Copy; codex?: Copy; both?: Copy }>;
    readAs?: Record<string, "hand-made-folder">;
    lockfile?: string[];
    registered?: boolean;
    pending?: boolean;
    copyFails?: string;
    release?: Record<string, string>;
    global?: boolean;
    latestRelease?: string;
    imported?: string[];
  } = {},
) {
  const copies = overrides.copies ?? {
    "code-review": { claude: "diverged", codex: "clean" },
  };
  const tree = overrides.global === true ? HOME : REPO;
  const lockfilePath =
    overrides.global === true
      ? `${APM_GLOBAL}/apm.lock.yaml`
      : `${REPO}/apm.lock.yaml`;
  const files: Record<string, string> = {
    [lockfilePath]: [
      "dependencies:",
      ...(overrides.lockfile ?? entry("code-review", FROM_THIS_HARNESS)),
    ].join("\n"),
  };
  const directories = new Set(["/", ROOT, tree, `${ROOT}/.apm/skills`]);
  for (const name of Object.keys(copies)) {
    for (const prefix of [".claude", ".agents"]) {
      const folder = `${tree}/${prefix}/skills/${name}`;
      const state = copies[name]?.[prefix === ".claude" ? "claude" : "codex"];
      if (state === "not-deployed") {
        continue;
      }
      directories.add(folder);
      files[`${folder}/SKILL.md`] = state === "diverged" ? EDITED : HELD;
    }
    directories.add(`${ROOT}/.apm/skills/${name}`);
    files[`${ROOT}/.apm/skills/${name}/SKILL.md`] = HELD;
  }

  const withRecordedHashes = (text: string) =>
    text.replace(/^- virtual_path: \.apm\/skills\/(.+)$/gm, (line, name) => {
      const hashes = Object.entries(
        deployed.recordedHashes(contentTarget, name),
      );
      return hashes.length === 0
        ? line
        : [
            line,
            "  deployed_file_hashes:",
            ...hashes.map(([file, hash]) => `    ${file}: ${hash}`),
          ].join("\n");
    });

  const fs = {
    realpath: async (path: string) => {
      if (!directories.has(path) && files[path] === undefined) {
        throw new Error("ENOENT");
      }
      return path;
    },
    isDirectory: async (path: string) => directories.has(path),
    isDirectoryEntry: async (path: string) => directories.has(path),
    exists: async (path: string) =>
      directories.has(path) || files[path] !== undefined,
    isFileEntry: async (path: string) => files[path] !== undefined,
    readFile: async (path: string) =>
      path === lockfilePath
        ? withRecordedHashes(files[path] as string)
        : (files[path] ?? null),
    stamp: async () => null,
    listRawEntries: async (path: string) => {
      const prefix = `${path}/`;
      const names = new Set<string>();
      for (const key of [...Object.keys(files), ...directories]) {
        if (key.startsWith(prefix)) {
          names.add(key.slice(prefix.length).split("/")[0] as string);
        }
      }
      return [...names].map((name) => ({
        name,
        isDirectory: directories.has(prefix + name),
        isSymlink: false,
      }));
    },
    writeFile: async (path: string, contents: string) => {
      files[path] = contents;
    },
    createNewFile: async () => false,
    remove: async () => {},
    ensureDir: async (path: string) => {
      directories.add(path);
    },
  };

  const toolCopy = (
    reading: { claude?: Copy; codex?: Copy; both?: Copy },
    tool: "claude" | "codex",
  ): ToolCopyState => {
    const state = reading[tool] ?? "clean";
    if (state === "not-deployed" && reading.both === "diverged") {
      return "deleted";
    }
    if (
      state === "clean" ||
      state === "diverged" ||
      state === "unverifiable" ||
      state === "not-deployed"
    ) {
      return state;
    }
    throw new Error(`no tool folder reads ${state}`);
  };
  const statesOf = (name: string) => {
    const reading = copies[name] ?? {};
    return {
      claude: toolCopy(reading, "claude"),
      codex: toolCopy(reading, "codex"),
    };
  };
  const deployed = inMemoryDeployedContent({ workingHarness: ROOT });
  for (const name of overrides.imported ?? []) {
    deployed.tree.write(
      `${ROOT}/.apm/skills/${name}/SKILL.md`,
      `${name}, edited\n`,
    );
  }
  const contentTarget = overrides.global === true ? GLOBAL_TARGET : REPO_TARGET;
  for (const name of Object.keys(copies)) {
    deployed.setCopy(contentTarget, name, statesOf(name));
  }
  const content = deployed.content;

  const committed = Object.fromEntries(
    Object.keys(copies).map((name) => [name, "tree-1"]),
  );
  const git = new InMemoryHarnessGit();
  git.commit("release", overrides.release ?? committed);
  git.settled(committed, "remote");
  git.tags = [{ name: "v1.0.0", commit: "release" }];

  const facts = {
    describe: async (path: string) =>
      files[path] === undefined
        ? null
        : {
            kind: "file" as const,
            size: (files[path] as string).length,
            hardLinks: 1,
            executable: false,
            identity: path,
          },
    openFollowingLinks: async (path: string) => {
      const text = files[path];
      return text === undefined ? "missing" : openBytes(Buffer.from(text));
    },
  };
  const importSkill = new ImportSkill({
    platform: "linux",
    resolveRoot: async () => ROOT,
    homeRoot: () => "/",
    fs,
    facts,
    git,
    copy: {
      copy: async (input) => {
        if (input.name === overrides.copyFails) {
          return { ok: false as const, error: "copy-failed" as const };
        }
        const path = `${input.destinationParent}/${input.name}`;
        directories.add(path);
        files[`${path}/SKILL.md`] = files[`${input.source}/SKILL.md`] as string;
        return { ok: true, path, skipped: 0 };
      },
    },
    deployedTargets: async () => [
      { treeRoot: tree, lockfilePath, roots: DEFAULT_GLOBAL_LAYOUT.roots },
    ],
  });

  let rootReads = 0;
  const reader = new GlobalDeployStateReader({
    platform: "linux",
    fs,
    globalLayout: () => DEFAULT_GLOBAL_LAYOUT,
    toolPresence: { detectGlobalTools: async () => ["claude", "codex"] },
    treeRoot: () => HOME,
    content,
    operations: {
      pending: async () =>
        overrides.pending === true
          ? {
              kind: "deploy" as const,
              release: "v1.0.0",
              desired: ["code-review"],
            }
          : null,
    },
  });
  const latestRelease = overrides.latestRelease;

  const locks = new InFlightLocks();
  const useCase = new ImportLocalEdits({
    platform: "linux",
    globalLayout: () => DEFAULT_GLOBAL_LAYOUT,
    registry: {
      resolveRegistered: async (path: string) =>
        overrides.registered === false || path !== REPO
          ? undefined
          : { path: REPO },
    },
    deployState: {
      read: async (path: string) => {
        const read = await reader.read(path);
        const state = read.ok
          ? {
              ...read,
              primitives: read.primitives.map((primitive) => {
                const copy = overrides.readAs?.[primitive.name];
                return copy === undefined ? primitive : { ...primitive, copy };
              }),
            }
          : read;
        return state.ok && latestRelease !== undefined
          ? {
              ...state,
              releaseHead: {
                release: "v1.0.0",
                latestRelease,
                changed: 0,
                selected: 1,
                comparedAt: null,
              },
            }
          : state;
      },
      readGlobal: (root: string) => reader.readGlobal(root),
    },
    content,
    tree: { ...fs, ...facts },
    globalRoot: () => APM_GLOBAL,
    home: () => HOME,
    importSkill,
    git,
    resolveRoot: async () => {
      rootReads += 1;
      return ROOT;
    },
    locks,
  });

  const edit = (name: string, tool: "claude" | "codex", state: Copy) => {
    copies[name] = { ...copies[name], [tool]: state };
    deployed.setCopy(contentTarget, name, statesOf(name));
  };
  return {
    useCase,
    files,
    locks,
    edit,
    git,
    rootReads: () => rootReads,
  };
}

const REPO_TARGET = { kind: "repo" as const, repoPath: REPO };
const GLOBAL_TARGET = { kind: "global" as const };

const CODEX_EDITED = `${EDITED}More.\n`;

function differingGlobalCopies() {
  const world = target({
    global: true,
    copies: { "code-review": { claude: "diverged", codex: "diverged" } },
  });
  world.files[`${HOME}/.agents/skills/code-review/SKILL.md`] = CODEX_EDITED;
  return world;
}

describe("ImportLocalEdits.check", () => {
  it("leaves out a skill whose edits the Working harness already holds", async () => {
    const { useCase } = target({
      copies: {
        "code-review": { claude: "diverged" },
        tdd: { codex: "diverged" },
      },
      lockfile: [
        ...entry("code-review", FROM_THIS_HARNESS),
        ...entry("tdd", FROM_THIS_HARNESS),
      ],
      imported: ["code-review"],
    });

    await expect(useCase.check(REPO_TARGET)).resolves.toEqual({
      ok: true,
      skills: [{ name: "tdd", refusal: null }],
    });
  });

  it("leaves out such a skill on Global too", async () => {
    const { useCase } = target({ global: true, imported: ["code-review"] });

    await expect(useCase.check(GLOBAL_TARGET)).resolves.toEqual({
      ok: true,
      skills: [],
    });
  });

  it("lists every Local edits skill from this Harness as eligible", async () => {
    const { useCase } = target({
      copies: {
        "code-review": { claude: "diverged" },
        tdd: { codex: "diverged" },
        clean: {},
      },
      lockfile: [
        ...entry("code-review", FROM_THIS_HARNESS),
        ...entry("tdd", FROM_THIS_HARNESS),
        ...entry("clean", FROM_THIS_HARNESS),
      ],
    });

    await expect(useCase.check(REPO_TARGET)).resolves.toEqual({
      ok: true,
      skills: [
        { name: "code-review", refusal: null },
        { name: "tdd", refusal: null },
      ],
    });
  });

  it("refuses a skill Import skill would add rather than update", async () => {
    const { useCase } = target({
      lockfile: [
        "- virtual_path: .apm/skills/code-review",
        "  resolved_ref: v1.0.0",
        "  package_type: claude_skill",
        ...FROM_THIS_HARNESS,
      ],
    });

    await expect(useCase.check(REPO_TARGET)).resolves.toEqual({
      ok: true,
      skills: [{ name: "code-review", refusal: "not-an-update" }],
    });
  });

  it("refuses another Harness's copy, an unproven origin and an Unverified copy, each by its own code", async () => {
    const { useCase } = target({
      copies: {
        "code-review": { claude: "diverged" },
        tdd: { claude: "diverged" },
        lint: { claude: "unverifiable", codex: "unverifiable" },
      },
      lockfile: [
        ...entry("code-review", [
          "  host: github.com",
          "  repo_url: someone/other-harness",
        ]),
        ...entry("tdd", []),
        ...entry("lint", FROM_THIS_HARNESS),
      ],
    });

    await expect(useCase.check(REPO_TARGET)).resolves.toEqual({
      ok: true,
      skills: [
        { name: "code-review", refusal: "deployed-copy" },
        { name: "tdd", refusal: "origin-unproven" },
        { name: "lint", refusal: "unverified" },
      ],
    });
  });

  it("offers no import for a hand-made skill folder and refuses it by name", async () => {
    const { useCase, files } = target({
      copies: { lint: { claude: "diverged" } },
      readAs: { lint: "hand-made-folder" },
      lockfile: [...entry("lint", FROM_THIS_HARNESS)],
    });
    const before = { ...files };

    await expect(useCase.check(REPO_TARGET)).resolves.toEqual({
      ok: true,
      skills: [],
    });
    await expect(
      useCase.execute({
        target: REPO_TARGET,
        names: ["lint"],
        undo: [],
        replace: [],
        selected: [],
      }),
    ).resolves.toEqual({
      ok: true,
      outcomes: [{ name: "lint", refusal: "no-local-edits" }],
    });
    expect(files).toEqual(before);
  });

  it("marks a skill over an own change and refuses one whose edit the Harness holds", async () => {
    const { useCase, files, git } = target({
      copies: {
        "code-review": { claude: "diverged" },
        tdd: { claude: "diverged" },
      },
      lockfile: [
        ...entry("code-review", FROM_THIS_HARNESS),
        ...entry("tdd", FROM_THIS_HARNESS),
      ],
    });
    git.working = { "code-review": "tree-2", tdd: "tree-1" };
    files[`${ROOT}/.apm/skills/tdd/SKILL.md`] = EDITED.replace(
      "name: code-review",
      "name: tdd",
    );

    await expect(useCase.check(REPO_TARGET)).resolves.toEqual({
      ok: true,
      skills: [
        {
          name: "code-review",
          refusal: null,
          undoesNewerSince: "v1.0.0",
          ownChange: true,
        },
        { name: "tdd", refusal: "nothing-to-carry-back" },
      ],
    });
  });

  it("judges a Local edits row whose edit no single tool folder holds, never calling it unedited", async () => {
    const { useCase } = target({
      copies: {
        "code-review": { both: "diverged", claude: "not-deployed" },
      },
    });

    await expect(useCase.check(REPO_TARGET)).resolves.toEqual({
      ok: true,
      skills: [{ name: "code-review", refusal: "nothing-to-carry-back" }],
    });
  });

  it("flags a skill whose Harness copy changed since its deployed release", async () => {
    const { useCase } = target({
      copies: {
        "code-review": { claude: "diverged" },
        tdd: { claude: "diverged" },
      },
      lockfile: [
        ...entry("code-review", FROM_THIS_HARNESS),
        ...entry("tdd", FROM_THIS_HARNESS),
      ],
      release: { "code-review": "tree-0", tdd: "tree-1" },
    });

    await expect(useCase.check(REPO_TARGET)).resolves.toEqual({
      ok: true,
      skills: [
        { name: "code-review", refusal: null, undoesNewerSince: "v1.0.0" },
        { name: "tdd", refusal: null },
      ],
    });
  });

  it("flags a skill whose deployed release the Harness cannot read", async () => {
    const { useCase, git } = target();
    git.commit("release", {});

    await expect(useCase.check(REPO_TARGET)).resolves.toEqual({
      ok: true,
      skills: [
        { name: "code-review", refusal: null, undoesNewerSince: "v1.0.0" },
      ],
    });
  });

  it("never flags a skill deployed from the latest release, even when its tag is unreadable", async () => {
    const { useCase, git } = target({ latestRelease: "v1.0.0" });
    git.unreadable.add("release");

    await expect(useCase.check(REPO_TARGET)).resolves.toEqual({
      ok: true,
      skills: [{ name: "code-review", refusal: null }],
    });
  });

  it("flags a skill from an older release whose tag is unreadable", async () => {
    const { useCase, git } = target({ latestRelease: "v1.1.0" });
    git.unreadable.add("release");

    await expect(useCase.check(REPO_TARGET)).resolves.toEqual({
      ok: true,
      skills: [
        { name: "code-review", refusal: null, undoesNewerSince: "v1.0.0" },
      ],
    });
  });

  it("reads the Harness state once per check, whatever the skill count", async () => {
    const { useCase, git, rootReads } = target({
      copies: {
        "code-review": { claude: "diverged" },
        tdd: { claude: "diverged" },
        lint: { claude: "diverged" },
      },
      lockfile: [
        ...entry("code-review", FROM_THIS_HARNESS),
        ...entry("tdd", FROM_THIS_HARNESS),
        ...entry("lint", FROM_THIS_HARNESS),
      ],
    });

    await useCase.check(REPO_TARGET);

    expect(rootReads()).toBe(1);
    const ownRead = 1;
    const judgedSkills = 3;
    const importSkillReadsPerJudgedSkill = 1;
    expect(git.movementReads).toBe(
      ownRead + judgedSkills * importSkillReadsPerJudgedSkill,
    );
  });

  it("lists a global skill with identical Claude Code and Codex edits as eligible", async () => {
    const { useCase } = target({
      global: true,
      copies: { "code-review": { claude: "diverged", codex: "diverged" } },
    });

    await expect(useCase.check(GLOBAL_TARGET)).resolves.toEqual({
      ok: true,
      skills: [{ name: "code-review", refusal: null }],
    });
  });

  it("lists a global skill whose edited copies differ with each copy's folder from home", async () => {
    const { useCase } = differingGlobalCopies();

    await expect(useCase.check(GLOBAL_TARGET)).resolves.toEqual({
      ok: true,
      skills: [
        {
          name: "code-review",
          refusal: null,
          folders: [
            "~/.claude/skills/code-review",
            "~/.agents/skills/code-review",
          ],
        },
      ],
    });
  });

  it("refuses a target with an Unfinished operation", async () => {
    const { useCase } = target({ pending: true });

    await expect(useCase.check(REPO_TARGET)).resolves.toEqual({
      ok: false,
      error: "unfinished-operation",
    });
  });

  it("refuses a repository outside the registry", async () => {
    const { useCase } = target({ registered: false });

    await expect(useCase.check(REPO_TARGET)).resolves.toEqual({
      ok: false,
      error: "repo-not-registered",
    });
  });
});

describe("ImportLocalEdits.execute", () => {
  it("lands the edited copy in the Working Harness", async () => {
    const { useCase, files } = target();

    const result = await useCase.execute({
      target: REPO_TARGET,
      names: ["code-review"],
      undo: [],
      replace: [],
      selected: [],
    });

    expect(result).toEqual({
      ok: true,
      outcomes: [{ name: "code-review", refusal: null }],
    });
    expect(files[`${ROOT}/.apm/skills/code-review/SKILL.md`]).toBe(EDITED);
  });

  it("lands identical global tool edits as one skill", async () => {
    const { useCase, files } = target({
      global: true,
      copies: { "code-review": { claude: "diverged", codex: "diverged" } },
    });

    await expect(
      useCase.execute({
        target: GLOBAL_TARGET,
        names: ["code-review"],
        undo: [],
        replace: [],
        selected: [],
      }),
    ).resolves.toEqual({
      ok: true,
      outcomes: [{ name: "code-review", refusal: null }],
    });
    expect(files[`${ROOT}/.apm/skills/code-review/SKILL.md`]).toBe(EDITED);
  });

  it("lands the selected one of differing global copies and leaves the other copy as it is", async () => {
    const { useCase, files } = differingGlobalCopies();

    await expect(
      useCase.execute({
        target: GLOBAL_TARGET,
        names: ["code-review"],
        undo: [],
        replace: [],
        selected: [
          { name: "code-review", folder: "~/.agents/skills/code-review" },
        ],
      }),
    ).resolves.toEqual({
      ok: true,
      outcomes: [{ name: "code-review", refusal: null }],
    });
    expect(files[`${ROOT}/.apm/skills/code-review/SKILL.md`]).toBe(
      CODEX_EDITED,
    );
    expect(files[`${HOME}/.claude/skills/code-review/SKILL.md`]).toBe(EDITED);
    expect(files[`${HOME}/.agents/skills/code-review/SKILL.md`]).toBe(
      CODEX_EDITED,
    );
  });

  it("refuses differing global copies when no copy is selected", async () => {
    const { useCase, files } = differingGlobalCopies();

    await expect(
      useCase.execute({
        target: GLOBAL_TARGET,
        names: ["code-review"],
        undo: [],
        replace: [],
        selected: [],
      }),
    ).resolves.toEqual({
      ok: true,
      outcomes: [{ name: "code-review", refusal: "copy-not-selected" }],
    });
    expect(files[`${ROOT}/.apm/skills/code-review/SKILL.md`]).toBe(HELD);
  });

  it("refuses a selected folder the check did not offer", async () => {
    const { useCase, files } = differingGlobalCopies();

    await expect(
      useCase.execute({
        target: GLOBAL_TARGET,
        names: ["code-review"],
        undo: [],
        replace: [],
        selected: [{ name: "code-review", folder: "~/elsewhere/code-review" }],
      }),
    ).resolves.toEqual({
      ok: true,
      outcomes: [{ name: "code-review", refusal: "copy-not-offered" }],
    });
    expect(files[`${ROOT}/.apm/skills/code-review/SKILL.md`]).toBe(HELD);
  });

  it("refuses a selection for a skill whose copies do not differ", async () => {
    const { useCase, files } = target({
      global: true,
      copies: { "code-review": { claude: "diverged", codex: "diverged" } },
    });

    await expect(
      useCase.execute({
        target: GLOBAL_TARGET,
        names: ["code-review"],
        undo: [],
        replace: [],
        selected: [
          { name: "code-review", folder: "~/.agents/skills/code-review" },
        ],
      }),
    ).resolves.toEqual({
      ok: true,
      outcomes: [{ name: "code-review", refusal: "copy-not-offered" }],
    });
    expect(files[`${ROOT}/.apm/skills/code-review/SKILL.md`]).toBe(HELD);
  });

  it("refuses a skill that no longer reads Local edits", async () => {
    const { useCase, edit, files } = target();
    edit("code-review", "claude", "clean");

    await expect(
      useCase.execute({
        target: REPO_TARGET,
        names: ["code-review"],
        undo: [],
        replace: [],
        selected: [],
      }),
    ).resolves.toEqual({
      ok: true,
      outcomes: [{ name: "code-review", refusal: "no-local-edits" }],
    });
    expect(files[`${ROOT}/.apm/skills/code-review/SKILL.md`]).toBe(HELD);
  });

  it("imports a skill whose clone copy lags but equals the next release, without marking it", async () => {
    const { useCase, git, files } = target({
      copies: { "code-review": { claude: "diverged" } },
    });
    git.commit(
      "merged",
      { "code-review": "tree-merged" },
      { parent: "remote" },
    );
    git.tip = "merged";
    git.working = { "code-review": "tree-merged" };

    await expect(useCase.check(REPO_TARGET)).resolves.toEqual({
      ok: true,
      skills: [
        { name: "code-review", refusal: null, undoesNewerSince: "v1.0.0" },
      ],
    });
    await expect(
      useCase.execute({
        target: REPO_TARGET,
        names: ["code-review"],
        undo: ["code-review"],
        replace: [],
        selected: [],
      }),
    ).resolves.toEqual({
      ok: true,
      outcomes: [{ name: "code-review", refusal: null }],
    });
    expect(files[`${ROOT}/.apm/skills/code-review/SKILL.md`]).toBe(EDITED);
  });

  it("replaces an own change only where the reader checked it", async () => {
    const { useCase, git, files } = target({
      copies: { "code-review": { claude: "diverged" } },
    });
    git.working = { "code-review": "tree-2" };

    await expect(
      useCase.execute({
        target: REPO_TARGET,
        names: ["code-review"],
        undo: ["code-review"],
        replace: ["code-review"],
        selected: [],
      }),
    ).resolves.toEqual({
      ok: true,
      outcomes: [{ name: "code-review", refusal: null }],
    });
    expect(files[`${ROOT}/.apm/skills/code-review/SKILL.md`]).toBe(EDITED);
  });

  it("re-judges at execute and still lands the other skills", async () => {
    const { useCase, git } = target({
      copies: {
        "code-review": { claude: "diverged" },
        tdd: { claude: "diverged" },
      },
      lockfile: [
        ...entry("code-review", FROM_THIS_HARNESS),
        ...entry("tdd", FROM_THIS_HARNESS),
      ],
    });
    await expect(useCase.check(REPO_TARGET)).resolves.toEqual({
      ok: true,
      skills: [
        { name: "code-review", refusal: null },
        { name: "tdd", refusal: null },
      ],
    });
    git.working = { "code-review": "tree-2", tdd: "tree-1" };

    await expect(
      useCase.execute({
        target: REPO_TARGET,
        names: ["code-review", "tdd"],
        undo: [],
        replace: [],
        selected: [],
      }),
    ).resolves.toEqual({
      ok: true,
      outcomes: [
        { name: "code-review", refusal: "replaces-own-change" },
        { name: "tdd", refusal: null },
      ],
    });
  });

  it("lands a flagged skill only where the author chose to undo the newer changes", async () => {
    const { useCase, files } = target({
      copies: {
        "code-review": { claude: "diverged" },
        tdd: { claude: "diverged" },
      },
      lockfile: [
        ...entry("code-review", FROM_THIS_HARNESS),
        ...entry("tdd", FROM_THIS_HARNESS),
      ],
      release: { "code-review": "tree-0", tdd: "tree-0" },
    });

    await expect(
      useCase.execute({
        target: REPO_TARGET,
        names: ["code-review", "tdd"],
        undo: ["tdd"],
        replace: [],
        selected: [],
      }),
    ).resolves.toEqual({
      ok: true,
      outcomes: [
        { name: "code-review", refusal: "undoes-newer-changes" },
        { name: "tdd", refusal: null },
      ],
    });
    expect(files[`${ROOT}/.apm/skills/code-review/SKILL.md`]).toBe(HELD);
    expect(files[`${ROOT}/.apm/skills/tdd/SKILL.md`]).toBe(EDITED);
  });

  it("refuses a skill the Harness moved past its release after the check", async () => {
    const { useCase, git } = target();
    await expect(useCase.check(REPO_TARGET)).resolves.toEqual({
      ok: true,
      skills: [{ name: "code-review", refusal: null }],
    });
    git.commit("pulled", { "code-review": "tree-2" }, { parent: "local" });
    git.head = "pulled";
    git.working = { "code-review": "tree-2" };

    await expect(
      useCase.execute({
        target: REPO_TARGET,
        names: ["code-review"],
        undo: [],
        replace: [],
        selected: [],
      }),
    ).resolves.toEqual({
      ok: true,
      outcomes: [{ name: "code-review", refusal: "undoes-newer-changes" }],
    });
  });

  it("keeps landing the other skills when one fails to copy", async () => {
    const { useCase, files } = target({
      copies: {
        "code-review": { claude: "diverged" },
        tdd: { claude: "diverged" },
      },
      lockfile: [
        ...entry("code-review", FROM_THIS_HARNESS),
        ...entry("tdd", FROM_THIS_HARNESS),
      ],
      copyFails: "code-review",
    });

    await expect(
      useCase.execute({
        target: REPO_TARGET,
        names: ["code-review", "tdd"],
        undo: [],
        replace: [],
        selected: [],
      }),
    ).resolves.toEqual({
      ok: true,
      outcomes: [
        { name: "code-review", refusal: "copy-failed" },
        { name: "tdd", refusal: null },
      ],
    });
    expect(files[`${ROOT}/.apm/skills/tdd/SKILL.md`]).toBe(EDITED);
  });

  it("refuses the run while another Harness change holds the lock", async () => {
    const { useCase, locks, files } = target();
    let result: unknown;

    await locks.run(ROOT, async () => {
      result = await useCase.execute({
        target: REPO_TARGET,
        names: ["code-review"],
        undo: [],
        replace: [],
        selected: [],
      });
    });

    expect(result).toEqual({ ok: false, error: "import-in-progress" });
    expect(files[`${ROOT}/.apm/skills/code-review/SKILL.md`]).toBe(HELD);
  });
});
