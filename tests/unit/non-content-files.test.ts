import { readFileSync } from "node:fs";
import { DeployedContentAdapter, GlobalDeployStateReader } from "@maestro/core";
import { describe, expect, it } from "vitest";
import { workingHarnessAt } from "../../packages/core/src/deploy/deployed-content.fake";
import {
  releasedFile,
  releasedTree,
} from "../../packages/core/src/deploy/fixture-harness.fake";
import { DEFAULT_GLOBAL_LAYOUT } from "../../packages/core/src/deploy/global-layout.fake";
import { InMemoryCopyTree } from "../../packages/core/src/filesystem/copy-tree-fs.fake";

const HOME = "/home";
const HARNESS = "/harness";
const GLOBAL_ROOT = `${HOME}/.apm`;
const LOCKFILE = `${GLOBAL_ROOT}/apm.lock.yaml`;
const FIXTURES = new URL("../fixtures/", import.meta.url);
const SKILLS = ["code-review", "commit-message"];
const CLAUDE = `${HOME}/.claude/skills/code-review`;
const AGENTS = `${HOME}/.agents/skills/code-review`;
const WORKING = `${HARNESS}/.apm/skills/code-review`;
const OPERATING_SYSTEM_FILES = [
  ".DS_Store",
  "._SKILL.md",
  "Thumbs.db",
  "desktop.ini",
];
const BYTECODE = {
  "scripts/__pycache__/tool.cpython-314.pyc": "sha256:pyc",
  "scripts/tool.pyo": "sha256:pyo",
};

const BOTH_AT_V1_THEN_CLAUDE_AT_V2 = readFileSync(
  new URL("apm.lock.1799-narrowed-global.yaml", FIXTURES),
  "utf8",
);

function globalWith(
  options: { released?: Record<string, string>; harness?: string } = {},
) {
  const tree = new InMemoryCopyTree();
  tree.write(LOCKFILE, BOTH_AT_V1_THEN_CLAUDE_AT_V2);
  for (const name of SKILLS) {
    tree.write(
      `${HOME}/.claude/skills/${name}/SKILL.md`,
      readFileSync(releasedFile("v2.0.0", name)),
    );
    tree.write(
      `${HOME}/.agents/skills/${name}/SKILL.md`,
      readFileSync(releasedFile("v1.0.0", name)),
    );
    tree.write(
      `${HARNESS}/.apm/skills/${name}/SKILL.md`,
      options.harness !== undefined && name === "code-review"
        ? options.harness
        : readFileSync(releasedFile("v2.0.0", name)),
    );
  }
  const reader = new GlobalDeployStateReader({
    platform: "linux",
    fs: tree.fileSystem(),
    globalLayout: () => DEFAULT_GLOBAL_LAYOUT,
    toolPresence: { detectGlobalTools: async () => ["claude", "codex"] },
    treeRoot: () => HOME,
    content: new DeployedContentAdapter({
      location: {
        platform: "linux",
        treeRoot: () => HOME,
        lockfilePath: () => LOCKFILE,
        toolRoots: () => DEFAULT_GLOBAL_LAYOUT.roots,
      },
      fs: tree,
      inventoryGit: {
        readSkillFilesAtTag: async (tag, name) =>
          releasedTree(tag, name, options.released),
      },
      workingHarness: workingHarnessAt(HARNESS),
    }),
    releaseTags: async () => ["v2.0.0", "v1.1.0", "v1.0.0"],
  });
  const read = async () => {
    const result = await reader.readGlobal(GLOBAL_ROOT);
    if (!result.ok) throw new Error("Global did not read");
    return result;
  };
  const codeReview = async () =>
    (await read()).folders.map((folder) => [
      folder.path,
      folder.primitives.find((primitive) => primitive.name === "code-review")
        ?.copy,
    ]);
  return { tree, read, codeReview };
}

describe("Copy readings over files that are not skill content", () => {
  it.each(OPERATING_SYSTEM_FILES)(
    "reads a copy beside a %s at its release, not as local edits",
    async (junk) => {
      const global = globalWith();
      global.tree.write(`${CLAUDE}/${junk}`, "junk\n");

      expect(await global.codeReview()).toStrictEqual([
        ["~/.claude/skills", undefined],
        ["~/.agents/skills", undefined],
      ]);
      expect((await global.read()).folders[0]?.notUpdated).toBeUndefined();
    },
  );

  it("reads a copy left at an older release beside a .DS_Store as still at that release", async () => {
    const global = globalWith();
    global.tree.write(`${AGENTS}/.DS_Store`, "junk\n");

    expect((await global.read()).folders[1]?.notUpdated).toStrictEqual({
      targetRelease: "v2.0.0",
      copies: [
        { name: "code-review", stillAt: "v1.1.0" },
        { name: "commit-message", stillAt: "v1.0.0" },
      ],
    });
  });

  it("reads a release that tracks Python bytecode as equal to the copy apm deployed from it", async () => {
    const global = globalWith({ released: BYTECODE });

    expect(await global.codeReview()).toStrictEqual([
      ["~/.claude/skills", undefined],
      ["~/.agents/skills", undefined],
    ]);
    expect((await global.read()).folders[0]?.notUpdated).toBeUndefined();
  });

  it("reads an edit the Working harness holds beside a .DS_Store as Edits in your clone", async () => {
    const global = globalWith({ harness: "imported edit\n" });
    global.tree.write(`${AGENTS}/SKILL.md`, "imported edit\n");
    global.tree.write(`${WORKING}/.DS_Store`, "junk\n");
    global.tree.write(`${WORKING}/scripts/__pycache__/x.pyc`, "bytecode\n");

    expect(await global.codeReview()).toStrictEqual([
      ["~/.claude/skills", undefined],
      ["~/.agents/skills", "edits-in-harness"],
    ]);
  });

  it("reads an edited copy beside a .DS_Store as Edits in your clone when the Working harness holds the edit", async () => {
    const global = globalWith({ harness: "imported edit\n" });
    global.tree.write(`${AGENTS}/SKILL.md`, "imported edit\n");
    global.tree.write(`${AGENTS}/.DS_Store`, "junk\n");

    expect(await global.codeReview()).toStrictEqual([
      ["~/.claude/skills", undefined],
      ["~/.agents/skills", "edits-in-harness"],
    ]);
  });

  it("reads a skill folder holding only a .DS_Store as missing", async () => {
    const global = globalWith();
    global.tree.remove(`${AGENTS}/SKILL.md`);
    global.tree.write(`${AGENTS}/.DS_Store`, "junk\n");

    expect((await global.read()).folders[1]?.missing).toStrictEqual([
      "code-review",
    ]);
  });
});
