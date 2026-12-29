import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  inMemoryDeployedContent,
  workingHarnessAt,
} from "../deploy/deployed-content.fake";
import {
  releasedFile,
  releasedTree,
  sha,
} from "../deploy/fixture-harness.fake";
import { DEFAULT_GLOBAL_LAYOUT } from "../deploy/global-layout.fake";
import { InMemoryCopyTree } from "../filesystem/copy-tree-fs.fake";
import { DeployedContentAdapter, type SkillTree, skillTree } from "../index";
import {
  DeployStateReader,
  GlobalDeployStateReader,
} from "./deploy-state-reader";

const HOME = "/home";
const HARNESS = "/harness";
const GLOBAL_ROOT = `${HOME}/.apm`;
const LOCKFILE = `${GLOBAL_ROOT}/apm.lock.yaml`;
const FIXTURES = new URL("../../../../tests/fixtures/", import.meta.url);

const BOTH_AT_V1_THEN_CLAUDE_AT_V2 = readFileSync(
  new URL("apm.lock.1799-narrowed-global.yaml", FIXTURES),
  "utf8",
);

const EDIT = "imported edit\n";

function globalWith(options: {
  claude?: string;
  agents?: string;
  harness?: string | null;
  tags?: readonly string[];
  readStored?: () => Promise<SkillTree | null>;
}) {
  const tree = new InMemoryCopyTree();
  tree.write(LOCKFILE, BOTH_AT_V1_THEN_CLAUDE_AT_V2);
  for (const name of ["code-review", "commit-message"]) {
    tree.write(
      `${HOME}/.claude/skills/${name}/SKILL.md`,
      readFileSync(releasedFile("v2.0.0", name)),
    );
    tree.write(
      `${HOME}/.agents/skills/${name}/SKILL.md`,
      readFileSync(releasedFile("v1.0.0", name)),
    );
  }
  if (options.claude !== undefined) {
    tree.write(`${HOME}/.claude/skills/code-review/SKILL.md`, options.claude);
  }
  if (options.agents !== undefined) {
    tree.write(`${HOME}/.agents/skills/code-review/SKILL.md`, options.agents);
  }
  for (const name of ["code-review", "commit-message"]) {
    tree.write(
      `${HARNESS}/.apm/skills/${name}/SKILL.md`,
      readFileSync(releasedFile("v2.0.0", name)),
    );
  }
  if (typeof options.harness === "string") {
    tree.write(`${HARNESS}/.apm/skills/code-review/SKILL.md`, options.harness);
  }
  const tags = options.tags ?? ["v2.0.0", "v1.1.0", "v1.0.0"];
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
          tag === "v3.0.0" && typeof options.harness === "string"
            ? skillTree([["SKILL.md", sha(options.harness)]])
            : releasedTree(tag, name),
      },
      workingHarness: {
        ...workingHarnessAt(options.harness === null ? undefined : HARNESS),
        ...(options.readStored === undefined
          ? {}
          : {
              git: {
                readWorkingSkillTrees: async () => [
                  { name: "code-review", treeHash: "stored" },
                ],
                readSkillTreeFiles: options.readStored,
              },
            }),
      },
    }),
    releaseTags: async () => tags,
  });
  return { reader, tree };
}

const folderCopies = async (reader: GlobalDeployStateReader) => {
  const result = await reader.readGlobal(GLOBAL_ROOT);
  return result.ok
    ? result.folders.map((folder) => [
        folder.path,
        folder.primitives.find((p) => p.name === "code-review")?.copy,
      ])
    : null;
};

describe("Edits in your clone on Global", () => {
  it("reads an edited copy the Working harness holds as Edits in your clone", async () => {
    const { reader } = globalWith({ agents: EDIT, harness: EDIT });

    expect(await folderCopies(reader)).toStrictEqual([
      ["~/.claude/skills", undefined],
      ["~/.agents/skills", "edits-in-harness"],
    ]);
  });

  it("reads the copy as Local edits again once it is edited after the import", async () => {
    const { reader } = globalWith({ agents: "edited again\n", harness: EDIT });

    expect(await folderCopies(reader)).toStrictEqual([
      ["~/.claude/skills", undefined],
      ["~/.agents/skills", "local-edits"],
    ]);
  });

  it("leaves the copy Local edits where no Working harness is connected", async () => {
    const { reader } = globalWith({ agents: EDIT, harness: null });

    expect(await folderCopies(reader)).toStrictEqual([
      ["~/.claude/skills", undefined],
      ["~/.agents/skills", "local-edits"],
    ]);
  });

  it("leaves the copy Local edits where the Working harness's skill cannot be read", async () => {
    const { reader, tree } = globalWith({ agents: EDIT, harness: EDIT });
    tree.remove(`${HARNESS}/.apm/skills/code-review`);
    tree.write(`${HARNESS}/.apm/skills/code-review`, "not a directory\n");

    expect(await folderCopies(reader)).toStrictEqual([
      ["~/.claude/skills", undefined],
      ["~/.agents/skills", "local-edits"],
    ]);
  });

  it("asks git once for a skill two folders hold in other line endings", async () => {
    let reads = 0;
    const { reader } = globalWith({
      claude: "imported edit\r\n",
      agents: "imported edit\r\n",
      harness: EDIT,
      readStored: async () => {
        reads += 1;
        return skillTree([["SKILL.md", sha(EDIT)]]);
      },
    });

    expect(await folderCopies(reader)).toStrictEqual([
      ["~/.claude/skills", "edits-in-harness"],
      ["~/.agents/skills", "edits-in-harness"],
    ]);
    expect(reads).toBe(1);
  });

  it("raises no copy reading once a release holds the imported work", async () => {
    const { reader } = globalWith({
      agents: EDIT,
      harness: EDIT,
      tags: ["v3.0.0", "v2.0.0", "v1.1.0", "v1.0.0"],
    });

    expect(await folderCopies(reader)).toStrictEqual([
      ["~/.claude/skills", undefined],
      ["~/.agents/skills", undefined],
    ]);
  });

  it("reads each folder on its own, and the skill list takes the worse reading", async () => {
    const { reader } = globalWith({
      claude: "edited apart\n",
      agents: EDIT,
      harness: EDIT,
    });

    const result = await reader.readGlobal(GLOBAL_ROOT);

    expect(await folderCopies(reader)).toStrictEqual([
      ["~/.claude/skills", "local-edits"],
      ["~/.agents/skills", "edits-in-harness"],
    ]);
    expect(
      result.ok &&
        result.primitives.find((p) => p.name === "code-review")?.copy,
    ).toBe("local-edits");
  });

  it("lets Edits in your clone outrank a clean folder in the skill list", async () => {
    const { reader } = globalWith({ agents: EDIT, harness: EDIT });

    const result = await reader.readGlobal(GLOBAL_ROOT);

    expect(
      result.ok &&
        result.primitives.find((p) => p.name === "code-review")?.copy,
    ).toBe("edits-in-harness");
  });
});

const REPO = "/repo";

function repoWith(options: {
  harness?: string;
  claude?: string;
  codex?: string;
}) {
  const fake = inMemoryDeployedContent({ workingHarness: HARNESS });
  const target = { kind: "repo" as const, repoPath: REPO };
  fake.setCopy(target, "tdd", "diverged");
  fake.setCopy(target, "grill", "diverged");
  if (options.claude !== undefined) {
    fake.editFile(`${REPO}/.claude/skills/tdd/SKILL.md`, options.claude);
  }
  if (options.codex !== undefined) {
    fake.editFile(`${REPO}/.agents/skills/tdd/SKILL.md`, options.codex);
  }
  if (options.harness !== undefined) {
    fake.tree.write(`${HARNESS}/.apm/skills/tdd/SKILL.md`, options.harness);
  }
  fake.tree.write(`${HARNESS}/.apm/skills/grill/SKILL.md`, "grill\n");
  const reader = new DeployStateReader({
    platform: "linux",
    fs: fake.tree.fileSystem(),
    content: fake.content,
  });
  const copies = async () => {
    const result = await reader.read(REPO);
    return result.ok
      ? result.primitives.map((primitive) => [primitive.name, primitive.copy])
      : null;
  };
  return { copies };
}

describe("Edits in your clone on a repository", () => {
  it("reads an edited copy the Working harness holds as Edits in your clone", async () => {
    const { copies } = repoWith({ harness: "tdd, edited\n" });

    expect(await copies()).toStrictEqual([
      ["tdd", "edits-in-harness"],
      ["grill", "local-edits"],
    ]);
  });

  it("reads Local edits where one tool's copy differs from the Working harness", async () => {
    const { copies } = repoWith({
      harness: "tdd, edited\n",
      codex: "tdd, edited apart\n",
    });

    expect(await copies()).toStrictEqual([
      ["tdd", "local-edits"],
      ["grill", "local-edits"],
    ]);
  });

  it("ignores a tool copy still equal to its record", async () => {
    const { copies } = repoWith({ harness: "tdd, edited\n", codex: "tdd\n" });

    expect(await copies()).toStrictEqual([
      ["tdd", "edits-in-harness"],
      ["grill", "local-edits"],
    ]);
  });

  it("leaves the copy Local edits where the Working harness lacks the skill", async () => {
    const { copies } = repoWith({});

    expect(await copies()).toStrictEqual([
      ["tdd", "local-edits"],
      ["grill", "local-edits"],
    ]);
  });
});
