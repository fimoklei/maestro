import { beforeEach, describe, expect, it, vi } from "vitest";
import { sha } from "../deploy/fixture-harness.fake";
import { DEFAULT_GLOBAL_LAYOUT } from "../deploy/global-layout.fake";
import type {
  CopySkillFolderInput,
  CopySkillFolderResult,
} from "../filesystem/copy-skill-folder";
import { openBytes } from "../filesystem/copy-tree-fs.fake";
import { type SkillTree, skillTree } from "../index";
import { InMemoryHarnessGit, type Skills } from "./harness-git.fake";
import { ImportSkill } from "./import-skill";

const ROOT = "/harness";
const SOURCE = "/work/Code Review";
const MANIFEST =
  "---\nname: whatever\ndescription: Reviews code.\n---\n\nBody.\n";
const HELD_MANIFEST = MANIFEST.replace("whatever", "code-review");
const ORIGIN = "git@github.com:acme/harness.git";
const NO_CONSENT = { replaceOwnChange: false };

const lockfile = (
  provenance: string[],
  virtualPath = ".apm/skills/code-review",
) =>
  [
    "dependencies:",
    `- virtual_path: ${virtualPath}`,
    "  resolved_ref: v1.0.0",
    "  package_type: claude_skill",
    ...provenance,
    "  deployed_files:",
    "  - .claude/skills/code-review",
    "  - .claude/skills/code-review/SKILL.md",
  ].join("\n");

const FROM_THIS_HARNESS = ["  host: github.com", "  repo_url: acme/harness"];

const unreachableFacts = {
  describe: async () => {
    throw new Error("facts port was reached");
  },
  openFollowingLinks: async () => {
    throw new Error("facts port was reached");
  },
};

const unreachableGit = new InMemoryHarnessGit();
unreachableGit.root = "/unreachable";

function harness(
  overrides: {
    files?: Record<string, string>;
    directories?: string[];
    executable?: string[];
    unreadable?: string[];
    deployedTargets?: { treeRoot: string; lockfilePath: string }[];
    copy?: () => Promise<CopySkillFolderResult>;
    originUrl?: string | null;
    harnessWorking?: Skills | null;
    homeRoot?: string;
    links?: Record<string, string>;
  } = {},
) {
  const files: Record<string, string> = {
    [`${SOURCE}/SKILL.md`]: MANIFEST,
    ...overrides.files,
  };
  const directories = new Set([
    "/",
    ROOT,
    SOURCE,
    ...(overrides.directories ?? []),
  ]);
  const copied: { input: CopySkillFolderInput }[] = [];

  const fs = {
    realpath: async (path: string) => {
      const target = overrides.links?.[path];
      if (target !== undefined) {
        return target;
      }
      if (!directories.has(path) && files[path] === undefined) {
        throw new Error("ENOENT");
      }
      return path;
    },
    isDirectory: async (path: string) => directories.has(path),
    exists: async (path: string) =>
      directories.has(path) || files[path] !== undefined,
    readFile: async (path: string) => {
      if (overrides.unreadable?.includes(path) === true) {
        throw new Error("EACCES");
      }
      return files[path] ?? null;
    },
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
    ensureDir: vi.fn(async (path: string) => {
      directories.add(path);
    }),
  };

  const executable = new Set(overrides.executable ?? []);
  const facts = {
    describe: async (path: string) =>
      files[path] === undefined
        ? null
        : {
            kind: "file" as const,
            size: (files[path] as string).length,
            hardLinks: 1,
            executable: executable.has(path),
            identity: path,
          },
    openFollowingLinks: async (path: string) => {
      const text = files[path];
      if (overrides.unreadable?.includes(path) === true) return null;
      return text === undefined ? "missing" : openBytes(Buffer.from(text));
    },
  };

  const git = new InMemoryHarnessGit().settled(
    { "code-review": HELD_MANIFEST },
    "remote",
  );
  git.working = overrides.harnessWorking ?? {
    "code-review": HELD_MANIFEST,
  };
  if (overrides.harnessWorking === null) {
    git.unreadable.add("working");
  }
  git.originUrl =
    overrides.originUrl === undefined ? ORIGIN : overrides.originUrl;

  const importSkill = new ImportSkill({
    platform: "linux",
    resolveRoot: async () => ROOT,
    homeRoot: () => overrides.homeRoot ?? "/",
    fs,
    facts,
    git,
    copy: {
      copy: async (input) => {
        copied.push({ input });
        if (overrides.copy) {
          return overrides.copy();
        }
        const staged = `${input.destinationParent}/.staging`;
        files[`${staged}/SKILL.md`] = MANIFEST;
        if (input.finalize !== undefined && !(await input.finalize(staged))) {
          return { ok: false, error: "copy-failed" };
        }
        const path = `${input.destinationParent}/${input.name}`;
        directories.add(path);
        files[`${path}/SKILL.md`] = files[`${staged}/SKILL.md`] as string;
        return { ok: true, path, skipped: 0 };
      },
    },
    deployedTargets: async () =>
      (overrides.deployedTargets ?? []).map((target) => ({
        ...target,
        roots: DEFAULT_GLOBAL_LAYOUT.roots,
      })),
  });

  return { importSkill, files, directories, copied, fs, git };
}

describe("ImportSkill.check", () => {
  it("proposes a slug from the folder name and refuses nothing", async () => {
    const { importSkill } = harness();

    const result = await importSkill.check({ source: SOURCE });

    expect(result).toEqual({
      ok: true,
      check: {
        mode: "add",
        name: "code-review",
        sourceBlocker: null,
        nameBlocker: null,
        advisories: [],
        category: null,
        ownChange: false,
      },
    });
  });

  it("refuses a source with no SKILL.md", async () => {
    const { importSkill } = harness({ directories: ["/work/empty"] });

    await expect(
      importSkill.check({ source: "/work/empty" }),
    ).resolves.toMatchObject({ check: { sourceBlocker: "missing-manifest" } });
  });

  it("refuses frontmatter that does not parse", async () => {
    const { importSkill } = harness({
      files: { [`${SOURCE}/SKILL.md`]: "---\n: :\n---\n" },
    });

    await expect(importSkill.check({ source: SOURCE })).resolves.toMatchObject({
      check: { sourceBlocker: "invalid-frontmatter" },
    });
  });

  it("refuses an empty description", async () => {
    const { importSkill } = harness({
      files: { [`${SOURCE}/SKILL.md`]: "---\ndescription: '  '\n---\n" },
    });

    await expect(importSkill.check({ source: SOURCE })).resolves.toMatchObject({
      check: { sourceBlocker: "empty-description" },
    });
  });

  it("refuses a source that is not a readable directory", async () => {
    const { importSkill } = harness();

    await expect(
      importSkill.check({ source: "/work/gone" }),
    ).resolves.toMatchObject({ check: { sourceBlocker: "source-unreadable" } });
  });

  it("refuses a folder outside the home ceiling", async () => {
    const outside = new ImportSkill({
      platform: "linux",
      resolveRoot: async () => ROOT,
      homeRoot: () => "/home/me",
      fs: {
        realpath: async (path: string) => path,
        isDirectory: async () => true,
        exists: async () => false,
        readFile: async () => MANIFEST,
        writeFile: async () => {},
        ensureDir: async () => {},
        listRawEntries: async () => [],
      },
      facts: unreachableFacts,
      copy: { copy: async () => ({ ok: false, error: "copy-failed" }) },
      git: unreachableGit,
      deployedTargets: async () => [],
    });

    await expect(outside.check({ source: SOURCE })).resolves.toMatchObject({
      check: { sourceBlocker: "outside-root" },
    });
  });

  it("refuses a recorded copy whose record names no origin", async () => {
    const deployed = "/repo/.claude/skills/code-review";
    const lockfile = [
      "dependencies:",
      "- virtual_path: skills/code-review",
      "  resolved_ref: v1.0.0",
      "  package_type: claude_skill",
      "  deployed_files:",
      "  - .claude/skills/code-review",
      "  - .claude/skills/code-review/SKILL.md",
    ].join("\n");
    const { importSkill } = harness({
      files: {
        [`${deployed}/SKILL.md`]: MANIFEST,
        "/repo/apm.lock.yaml": lockfile,
      },
      directories: [deployed],
      deployedTargets: [
        { treeRoot: "/repo", lockfilePath: "/repo/apm.lock.yaml" },
      ],
    });

    await expect(
      importSkill.check({ source: deployed }),
    ).resolves.toMatchObject({
      check: { mode: "add", sourceBlocker: "origin-unproven" },
    });
  });

  const deployedInRepo = (
    provenance: string[],
    overrides: Parameters<typeof harness>[0] = {},
  ) => {
    const deployed = "/repo/.claude/skills/code-review";
    return {
      deployed,
      ...harness({
        ...overrides,
        files: {
          [`${deployed}/SKILL.md`]: MANIFEST,
          "/repo/apm.lock.yaml": lockfile(provenance),
          ...overrides.files,
        },
        directories: [
          deployed,
          `${ROOT}/.apm/skills/code-review`,
          ...(overrides.directories ?? []),
        ],
        deployedTargets: overrides.deployedTargets ?? [
          { treeRoot: "/repo", lockfilePath: "/repo/apm.lock.yaml" },
        ],
      }),
    };
  };

  it("offers an update for a copy this Harness's own record deployed", async () => {
    const { importSkill, deployed } = deployedInRepo(FROM_THIS_HARNESS);

    await expect(
      importSkill.check({ source: deployed }),
    ).resolves.toMatchObject({
      check: {
        mode: "update",
        name: "code-review",
        sourceBlocker: null,
        nameBlocker: null,
      },
    });
  });

  // The shape apm 0.29.0 writes for a Root package.
  const rootPackageLockfile = (provenance: string[], prefix = ".claude") =>
    [
      "dependencies:",
      "- name: harness",
      "  resolved_ref: v1.0.0",
      "  package_type: apm_package",
      ...provenance,
      "  deployed_files:",
      `  - ${prefix}/skills/caveman`,
      `  - ${prefix}/skills/caveman/SKILL.md`,
      `  - ${prefix}/skills/code-review`,
      `  - ${prefix}/skills/code-review/SKILL.md`,
    ].join("\n");

  const deployedByRootPackage = (
    provenance: string[],
    prefix = ".claude",
    treeRoot = "/repo",
    lockfilePath = "/repo/apm.lock.yaml",
  ) => {
    const deployed = `${treeRoot}/${prefix}/skills/code-review`;
    return {
      deployed,
      ...harness({
        files: {
          [`${deployed}/SKILL.md`]: MANIFEST,
          [lockfilePath]: rootPackageLockfile(provenance, prefix),
        },
        directories: [deployed, `${ROOT}/.apm/skills/code-review`],
        deployedTargets: [{ treeRoot, lockfilePath }],
      }),
    };
  };

  it("offers an update for a copy this Harness's Root package deployed", async () => {
    const { importSkill, deployed } = deployedByRootPackage(FROM_THIS_HARNESS);

    await expect(
      importSkill.check({ source: deployed }),
    ).resolves.toMatchObject({
      check: {
        mode: "update",
        name: "code-review",
        sourceBlocker: null,
        nameBlocker: null,
      },
    });
  });

  it("offers an update for a copy this Harness's Root package deployed globally for Codex", async () => {
    const { importSkill, deployed } = deployedByRootPackage(
      FROM_THIS_HARNESS,
      ".agents",
      "/home",
      "/home/.apm/apm.lock.yaml",
    );

    await expect(
      importSkill.check({ source: deployed }),
    ).resolves.toMatchObject({
      check: { mode: "update", name: "code-review", sourceBlocker: null },
    });
  });

  it("takes no provenance from an absolute row outside the target's folders", async () => {
    const deployed = "/elsewhere/skills/code-review";
    const { importSkill } = harness({
      files: {
        [`${deployed}/SKILL.md`]: MANIFEST,
        "/home/.apm/apm.lock.yaml": rootPackageLockfile(
          FROM_THIS_HARNESS,
          "/elsewhere",
        ),
      },
      directories: [deployed, `${ROOT}/.apm/skills/code-review`],
      deployedTargets: [
        { treeRoot: "/home", lockfilePath: "/home/.apm/apm.lock.yaml" },
      ],
    });

    await expect(
      importSkill.check({ source: deployed }),
    ).resolves.toMatchObject({ check: { mode: "add", sourceBlocker: null } });
  });

  it("refuses a copy a Root package from another repository deployed", async () => {
    const { importSkill, deployed } = deployedByRootPackage([
      "  host: github.com",
      "  repo_url: someone-else/harness",
    ]);

    await expect(
      importSkill.check({ source: deployed }),
    ).resolves.toMatchObject({
      check: { mode: "add", sourceBlocker: "deployed-copy" },
    });
  });

  it("refuses a Root package copy under a skill name the Harness does not hold", async () => {
    const { importSkill } = harness({
      files: {
        "/repo/.claude/skills/caveman/SKILL.md": MANIFEST,
        "/repo/apm.lock.yaml": rootPackageLockfile(FROM_THIS_HARNESS),
      },
      directories: ["/repo/.claude/skills/caveman"],
      deployedTargets: [
        { treeRoot: "/repo", lockfilePath: "/repo/apm.lock.yaml" },
      ],
    });

    await expect(
      importSkill.check({ source: "/repo/.claude/skills/caveman" }),
    ).resolves.toMatchObject({
      check: { mode: "add", sourceBlocker: "deployed-copy" },
    });
  });

  it("refuses the skills directory a Root package deployed into", async () => {
    const { importSkill } = harness({
      files: {
        "/repo/.claude/skills/SKILL.md": MANIFEST,
        "/repo/apm.lock.yaml": [
          rootPackageLockfile(FROM_THIS_HARNESS),
          "  - .claude/skills",
        ].join("\n"),
      },
      directories: ["/repo/.claude/skills"],
      deployedTargets: [
        { treeRoot: "/repo", lockfilePath: "/repo/apm.lock.yaml" },
      ],
    });

    await expect(
      importSkill.check({ source: "/repo/.claude/skills" }),
    ).resolves.toMatchObject({
      check: { mode: "add", sourceBlocker: "deployed-copy" },
    });
  });

  it("offers an update for a globally deployed copy too", async () => {
    const deployed = "/home/.claude/skills/code-review";
    const { importSkill } = harness({
      files: {
        [`${deployed}/SKILL.md`]: MANIFEST,
        "/home/.apm/apm.lock.yaml": lockfile(FROM_THIS_HARNESS),
      },
      directories: [deployed, `${ROOT}/.apm/skills/code-review`],
      deployedTargets: [
        { treeRoot: "/home", lockfilePath: "/home/.apm/apm.lock.yaml" },
      ],
    });

    await expect(
      importSkill.check({ source: deployed }),
    ).resolves.toMatchObject({
      check: { mode: "update", name: "code-review" },
    });
  });

  it("reads two spellings of one remote as one origin", async () => {
    const { importSkill, deployed } = deployedInRepo(FROM_THIS_HARNESS, {
      originUrl: "https://github.com/acme/harness.git",
    });

    await expect(
      importSkill.check({ source: deployed }),
    ).resolves.toMatchObject({ check: { mode: "update" } });
  });

  it("refuses a copy whose record names a different repository", async () => {
    const { importSkill, deployed } = deployedInRepo([
      "  host: github.com",
      "  repo_url: someone-else/their-harness",
    ]);

    await expect(
      importSkill.check({ source: deployed }),
    ).resolves.toMatchObject({
      check: { mode: "add", sourceBlocker: "deployed-copy" },
    });
  });

  it("refuses a copy whose record cannot prove its origin", async () => {
    const { importSkill, deployed } = deployedInRepo(["  host: github.com"]);

    await expect(
      importSkill.check({ source: deployed }),
    ).resolves.toMatchObject({
      check: { mode: "add", sourceBlocker: "origin-unproven" },
    });
  });

  it("refuses a copy under a skill name the Harness does not hold", async () => {
    const deployed = "/repo/.claude/skills/code-review";
    const { importSkill } = harness({
      files: {
        [`${deployed}/SKILL.md`]: MANIFEST,
        "/repo/apm.lock.yaml": lockfile(FROM_THIS_HARNESS),
      },
      directories: [deployed],
      deployedTargets: [
        { treeRoot: "/repo", lockfilePath: "/repo/apm.lock.yaml" },
      ],
    });

    await expect(
      importSkill.check({ source: deployed }),
    ).resolves.toMatchObject({
      check: { mode: "add", sourceBlocker: "deployed-copy" },
    });
  });

  it("refuses a copy whose record names something that is not a skill slug", async () => {
    const deployed = "/repo/.claude/skills/code-review";
    const { importSkill } = harness({
      files: {
        [`${deployed}/SKILL.md`]: MANIFEST,
        "/repo/apm.lock.yaml": lockfile(
          FROM_THIS_HARNESS,
          ".apm/skills/Code Review",
        ),
      },
      directories: [deployed, `${ROOT}/.apm/skills/Code Review`],
      deployedTargets: [
        { treeRoot: "/repo", lockfilePath: "/repo/apm.lock.yaml" },
      ],
    });

    await expect(
      importSkill.check({ source: deployed }),
    ).resolves.toMatchObject({
      check: { mode: "add", sourceBlocker: "deployed-copy" },
    });
  });

  it("keeps a copy outside the ceiling out of update mode, record or no record", async () => {
    const { importSkill, deployed } = deployedInRepo(FROM_THIS_HARNESS, {
      homeRoot: "/elsewhere",
    });

    await expect(
      importSkill.check({ source: deployed }),
    ).resolves.toMatchObject({
      check: {
        mode: "add",
        name: "code-review",
        sourceBlocker: "outside-root",
        nameBlocker: "name-taken",
      },
    });
  });

  it("marks an update over an own change without refusing it", async () => {
    const { importSkill, deployed } = deployedInRepo(FROM_THIS_HARNESS, {
      harnessWorking: { "code-review": "edited" },
    });

    await expect(
      importSkill.check({ source: deployed }),
    ).resolves.toMatchObject({
      check: { mode: "update", sourceBlocker: null, ownChange: true },
    });
  });

  it("marks no own change where a lagging clone holds the next release uncommitted", async () => {
    const lagging = deployedInRepo(FROM_THIS_HARNESS, {
      harnessWorking: { "code-review": "merged on GitHub" },
    });
    lagging.git.commit(
      "merged",
      { "code-review": "merged on GitHub" },
      { parent: "remote" },
    );
    lagging.git.tip = "merged";

    await expect(
      lagging.importSkill.check({ source: lagging.deployed }),
    ).resolves.toMatchObject({
      check: { mode: "update", sourceBlocker: null, ownChange: false },
    });
  });

  it("counts an unreadable clone as an own change", async () => {
    const { importSkill, deployed } = deployedInRepo(FROM_THIS_HARNESS, {
      harnessWorking: null,
    });

    await expect(
      importSkill.check({ source: deployed }),
    ).resolves.toMatchObject({
      check: { mode: "update", sourceBlocker: null, ownChange: true },
    });
  });

  const update = (
    copy: Record<string, string>,
    held: Record<string, string>,
    executableInCopy: string[] = [],
  ) => {
    const prefix = (root: string, files: Record<string, string>) =>
      Object.fromEntries(
        Object.entries(files).map(([name, text]) => [`${root}/${name}`, text]),
      );
    return deployedInRepo(FROM_THIS_HARNESS, {
      files: {
        ...prefix("/repo/.claude/skills/code-review", copy),
        ...prefix(`${ROOT}/.apm/skills/code-review`, held),
      },
      executable: executableInCopy.map(
        (name) => `/repo/.claude/skills/code-review/${name}`,
      ),
    });
  };

  it("refuses an update that holds what the Harness holds already", async () => {
    const { importSkill, deployed } = update(
      { "SKILL.md": HELD_MANIFEST },
      { "SKILL.md": HELD_MANIFEST },
    );

    await expect(
      importSkill.check({ source: deployed }),
    ).resolves.toMatchObject({
      check: { mode: "update", sourceBlocker: "nothing-to-carry-back" },
    });
  });

  it("refuses an update whose only edit is the name the copy stamps back", async () => {
    const { importSkill, deployed } = update(
      { "SKILL.md": MANIFEST },
      { "SKILL.md": HELD_MANIFEST },
    );

    await expect(
      importSkill.check({ source: deployed }),
    ).resolves.toMatchObject({
      check: { mode: "update", sourceBlocker: "nothing-to-carry-back" },
    });
  });

  it("carries an update through where one file differs", async () => {
    const { importSkill, deployed } = update(
      { "SKILL.md": HELD_MANIFEST, "steps.md": "One.\n" },
      { "SKILL.md": HELD_MANIFEST, "steps.md": "Two.\n" },
    );

    await expect(
      importSkill.check({ source: deployed }),
    ).resolves.toMatchObject({
      check: { mode: "update", sourceBlocker: null },
    });
  });

  it("carries an update through where only a file's executable bit differs", async () => {
    const { importSkill, deployed } = update(
      { "SKILL.md": HELD_MANIFEST, "run.sh": "One.\n" },
      { "SKILL.md": HELD_MANIFEST, "run.sh": "One.\n" },
      ["run.sh"],
    );

    await expect(
      importSkill.check({ source: deployed }),
    ).resolves.toMatchObject({
      check: { mode: "update", sourceBlocker: null },
    });
  });

  it("carries an update through where the Harness holds a file the copy does not", async () => {
    const held = { "SKILL.md": HELD_MANIFEST, "steps.md": "One.\n" };
    const { importSkill, deployed, git } = update(
      { "SKILL.md": HELD_MANIFEST },
      held,
    );
    git.readSkillTreeFiles = async () =>
      skillTree(Object.entries(held).map(([path, text]) => [path, sha(text)]));

    await expect(
      importSkill.check({ source: deployed }),
    ).resolves.toMatchObject({
      check: { mode: "update", sourceBlocker: null },
    });
  });

  it("keeps refusing a copy nothing can be compared against", async () => {
    const { importSkill, deployed } = deployedInRepo(FROM_THIS_HARNESS, {
      originUrl: null,
    });

    await expect(
      importSkill.check({ source: deployed }),
    ).resolves.toMatchObject({
      check: { mode: "add", sourceBlocker: "deployed-copy" },
    });
  });

  it("lets a folder through that an unreadable record claims nothing about", async () => {
    const authored = "/repo/.claude/skills/code-review";
    const { importSkill } = harness({
      files: {
        [`${authored}/SKILL.md`]: MANIFEST,
        "/repo/apm.lock.yaml": lockfile(FROM_THIS_HARNESS),
      },
      directories: [authored, `${ROOT}/.apm/skills/code-review`],
      unreadable: ["/repo/apm.lock.yaml"],
      deployedTargets: [
        { treeRoot: "/repo", lockfilePath: "/repo/apm.lock.yaml" },
      ],
    });

    await expect(
      importSkill.check({ source: authored }),
    ).resolves.toMatchObject({ check: { mode: "add", sourceBlocker: null } });
  });

  it("lets a folder through that an unparseable record claims nothing about", async () => {
    const authored = "/repo/.claude/skills/code-review";
    const { importSkill } = harness({
      files: {
        [`${authored}/SKILL.md`]: MANIFEST,
        "/repo/apm.lock.yaml": "dependencies: [",
      },
      directories: [authored],
      deployedTargets: [
        { treeRoot: "/repo", lockfilePath: "/repo/apm.lock.yaml" },
      ],
    });

    await expect(
      importSkill.check({ source: authored }),
    ).resolves.toMatchObject({ check: { mode: "add", sourceBlocker: null } });
  });

  it("lets a hand-authored skill through even though it sits where a deploy would write (#667)", async () => {
    const authored = "/repo/.claude/skills/code-review";
    const { importSkill } = harness({
      files: {
        [`${authored}/SKILL.md`]: MANIFEST,
        "/repo/apm.lock.yaml": "dependencies: []",
      },
      directories: [authored],
      deployedTargets: [
        { treeRoot: "/repo", lockfilePath: "/repo/apm.lock.yaml" },
      ],
    });

    await expect(
      importSkill.check({ source: authored }),
    ).resolves.toMatchObject({ check: { sourceBlocker: null } });
  });

  it("reports a name the harness already holds on the name, not the source", async () => {
    const { importSkill } = harness({
      directories: [`${ROOT}/.apm/skills/code-review`],
    });

    await expect(importSkill.check({ source: SOURCE })).resolves.toMatchObject({
      check: { sourceBlocker: null, nameBlocker: "name-taken" },
    });
  });

  it("refuses a chosen name that is not a slug", async () => {
    const { importSkill } = harness();

    await expect(
      importSkill.check({ source: SOURCE, name: "Code Review" }),
    ).resolves.toMatchObject({ check: { nameBlocker: "invalid-name" } });
  });

  it("reports the conventions without refusing", async () => {
    const long = `---\ndescription: ${"d".repeat(1025)}\n---\n${"line\n".repeat(500)}`;
    const { importSkill } = harness({
      files: { [`${SOURCE}/SKILL.md`]: long },
    });

    await expect(importSkill.check({ source: SOURCE })).resolves.toMatchObject({
      check: {
        sourceBlocker: null,
        nameBlocker: null,
        advisories: ["long-manifest", "long-description"],
      },
    });
  });

  it("returns the category SKILL.md names under metadata, trimmed", async () => {
    const { importSkill } = harness({
      files: {
        [`${SOURCE}/SKILL.md`]:
          "---\ndescription: Reviews code.\nmetadata:\n  category: '  code review '\n---\n",
      },
    });

    await expect(importSkill.check({ source: SOURCE })).resolves.toMatchObject({
      check: { category: "code review" },
    });
  });

  it.each([
    ["no metadata", "description: Reviews code.\n"],
    ["a number", "description: Reviews code.\nmetadata:\n  category: 3\n"],
    ["a list", "description: Reviews code.\nmetadata:\n  category: [a, b]\n"],
    [
      "metadata that is a string",
      "description: Reviews code.\nmetadata: docs\n",
    ],
    [
      "a blank name",
      "description: Reviews code.\nmetadata:\n  category: ' '\n",
    ],
    [
      "a name past 64 characters",
      `description: Reviews code.\nmetadata:\n  category: ${"a".repeat(65)}\n`,
    ],
  ])("reads %s as no category", async (_case, frontmatter) => {
    const { importSkill } = harness({
      files: { [`${SOURCE}/SKILL.md`]: `---\n${frontmatter}---\n` },
    });

    await expect(importSkill.check({ source: SOURCE })).resolves.toMatchObject({
      check: { category: null },
    });
  });

  it("reports an unconnected harness rather than a blocker", async () => {
    const unconnected = new ImportSkill({
      platform: "linux",
      resolveRoot: async () => undefined,
      homeRoot: () => "/",
      fs: {
        realpath: async (path: string) => path,
        isDirectory: async () => true,
        exists: async () => false,
        readFile: async () => MANIFEST,
        writeFile: async () => {},
        ensureDir: async () => {},
        listRawEntries: async () => [],
      },
      facts: unreachableFacts,
      copy: { copy: async () => ({ ok: false, error: "copy-failed" }) },
      git: unreachableGit,
      deployedTargets: async () => [],
    });

    await expect(unconnected.check({ source: SOURCE })).resolves.toEqual({
      ok: false,
      error: "not-configured",
    });
  });
});

describe("ImportSkill.execute", () => {
  let disk: ReturnType<typeof harness>;

  beforeEach(() => {
    disk = harness();
  });

  it("copies the folder under the harness's skills directory", async () => {
    const result = await disk.importSkill.execute(
      { source: SOURCE },
      NO_CONSENT,
    );

    expect(result).toEqual({
      ok: true,
      mode: "add",
      name: "code-review",
      skipped: 0,
    });
    expect(disk.copied).toMatchObject([
      {
        input: {
          source: SOURCE,
          destinationParent: `${ROOT}/.apm/skills`,
          name: "code-review",
        },
      },
    ]);
    expect(disk.fs.ensureDir).toHaveBeenCalledWith(`${ROOT}/.apm/skills`);
  });

  it("creates no skills folder behind a .apm link that leaves the Harness", async () => {
    const linked = harness({ links: { [`${ROOT}/.apm`]: "/elsewhere" } });

    await expect(
      linked.importSkill.execute({ source: SOURCE }, NO_CONSENT),
    ).resolves.toEqual({ ok: false, error: "destination-unsafe" });
    expect(linked.directories.has(`${ROOT}/.apm/skills`)).toBe(false);
    expect(linked.copied).toEqual([]);
  });

  it("rewrites the copied manifest's name to the directory name", async () => {
    await disk.importSkill.execute(
      { source: SOURCE, name: "reviewer" },
      NO_CONSENT,
    );

    expect(disk.files[`${ROOT}/.apm/skills/reviewer/SKILL.md`]).toContain(
      "name: reviewer",
    );
  });

  it("refuses before copying when the name is taken", async () => {
    const taken = harness({ directories: [`${ROOT}/.apm/skills/code-review`] });

    await expect(
      taken.importSkill.execute({ source: SOURCE }, NO_CONSENT),
    ).resolves.toEqual({ ok: false, error: "name-taken" });
    expect(taken.copied).toEqual([]);
  });

  it("copies nothing from a copy whose record cannot prove its origin", async () => {
    const deployed = "/repo/.claude/skills/code-review";
    const unproven = harness({
      files: {
        [`${deployed}/SKILL.md`]: MANIFEST,
        "/repo/apm.lock.yaml": lockfile(["  host: github.com"]),
      },
      directories: [deployed, `${ROOT}/.apm/skills/code-review`],
      deployedTargets: [
        { treeRoot: "/repo", lockfilePath: "/repo/apm.lock.yaml" },
      ],
    });

    await expect(
      unproven.importSkill.execute({ source: deployed }, NO_CONSENT),
    ).resolves.toEqual({ ok: false, error: "origin-unproven" });
    expect(unproven.copied).toEqual([]);
  });

  it("replaces the Harness's own folder when it updates a deployed copy", async () => {
    const deployed = "/repo/.claude/skills/code-review";
    const update = harness({
      files: {
        [`${deployed}/SKILL.md`]: MANIFEST,
        "/repo/apm.lock.yaml": lockfile(FROM_THIS_HARNESS),
      },
      directories: [deployed, `${ROOT}/.apm/skills/code-review`],
      deployedTargets: [
        { treeRoot: "/repo", lockfilePath: "/repo/apm.lock.yaml" },
      ],
    });

    await expect(
      update.importSkill.execute({ source: deployed }, NO_CONSENT),
    ).resolves.toEqual({
      ok: true,
      mode: "update",
      name: "code-review",
      skipped: 0,
    });
    expect(update.copied).toMatchObject([
      {
        input: {
          source: deployed,
          destinationParent: `${ROOT}/.apm/skills`,
          name: "code-review",
          replaceExisting: true,
        },
      },
    ]);
  });

  it("copies nothing for an update that carries no change", async () => {
    const deployed = "/repo/.claude/skills/code-review";
    const update = harness({
      files: {
        [`${deployed}/SKILL.md`]: HELD_MANIFEST,
        [`${ROOT}/.apm/skills/code-review/SKILL.md`]: HELD_MANIFEST,
        "/repo/apm.lock.yaml": lockfile(FROM_THIS_HARNESS),
      },
      directories: [deployed, `${ROOT}/.apm/skills/code-review`],
      deployedTargets: [
        { treeRoot: "/repo", lockfilePath: "/repo/apm.lock.yaml" },
      ],
    });

    await expect(
      update.importSkill.execute({ source: deployed }, NO_CONSENT),
    ).resolves.toEqual({ ok: false, error: "nothing-to-carry-back" });
    expect(update.copied).toEqual([]);
  });

  it("refuses at confirm an own change the reader did not agree to replace", async () => {
    const deployed = "/repo/.claude/skills/code-review";
    const update = harness({
      files: {
        [`${deployed}/SKILL.md`]: MANIFEST,
        "/repo/apm.lock.yaml": lockfile(FROM_THIS_HARNESS),
      },
      directories: [deployed, `${ROOT}/.apm/skills/code-review`],
      deployedTargets: [
        { treeRoot: "/repo", lockfilePath: "/repo/apm.lock.yaml" },
      ],
    });
    await update.importSkill.check({ source: deployed });
    update.git.working = { "code-review": "edited" };

    await expect(
      update.importSkill.execute(
        { source: deployed },
        { replaceOwnChange: false },
      ),
    ).resolves.toEqual({ ok: false, error: "replaces-own-change" });
    expect(update.copied).toEqual([]);
  });

  it("replaces an own change the reader agreed to replace", async () => {
    const deployed = "/repo/.claude/skills/code-review";
    const update = harness({
      files: {
        [`${deployed}/SKILL.md`]: MANIFEST,
        "/repo/apm.lock.yaml": lockfile(FROM_THIS_HARNESS),
      },
      directories: [deployed, `${ROOT}/.apm/skills/code-review`],
      deployedTargets: [
        { treeRoot: "/repo", lockfilePath: "/repo/apm.lock.yaml" },
      ],
      harnessWorking: { "code-review": "edited" },
    });

    await expect(
      update.importSkill.execute(
        { source: deployed },
        { replaceOwnChange: true },
      ),
    ).resolves.toMatchObject({ ok: true, mode: "update" });
    expect(update.copied).toHaveLength(1);
  });

  it.each<[string, SkillTree | null, string]>([
    ["cannot read", null, "One.\r\n"],
    ["stores in LF", skillTree([["SKILL.md", sha(HELD_MANIFEST)]]), "One.\n"],
  ])(
    "settles the line endings of a skill git %s",
    async (_, stored, landed) => {
      const deployed = "/repo/.claude/skills/code-review";
      const update = harness({
        files: {
          [`${deployed}/SKILL.md`]: MANIFEST,
          [`${ROOT}/.apm/skills/code-review/SKILL.md`]: HELD_MANIFEST,
          [`${deployed}/steps.md`]: "One.\r\n",
          "/repo/apm.lock.yaml": lockfile(FROM_THIS_HARNESS),
        },
        directories: [deployed, `${ROOT}/.apm/skills/code-review`],
        deployedTargets: [
          { treeRoot: "/repo", lockfilePath: "/repo/apm.lock.yaml" },
        ],
      });
      update.git.readSkillTreeFiles = async () => stored;

      await update.importSkill.execute({ source: deployed }, NO_CONSENT);

      const [copy] = update.copied;
      expect(
        copy?.input.toLanded("steps.md", Buffer.from("One.\r\n")).toString(),
      ).toBe(landed);
    },
  );

  it("passes a refused copy back as its own reason", async () => {
    const failing = harness({
      copy: async () => ({ ok: false, error: "too-many-files" }),
    });

    await expect(
      failing.importSkill.execute({ source: SOURCE }, NO_CONSENT),
    ).resolves.toEqual({ ok: false, error: "too-many-files" });
  });
});
