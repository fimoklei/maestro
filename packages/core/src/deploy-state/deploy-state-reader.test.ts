import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import type { SupportedTool } from "../deploy/deploy-tools";
import { REPO_TOOL_ROOTS, resolveGlobalLayout } from "../deploy/deploy-tools";
import {
  copiesIn,
  inMemoryDeployedContent,
} from "../deploy/deployed-content.fake";
import { DEFAULT_GLOBAL_LAYOUT } from "../deploy/global-layout.fake";
import { InMemoryCopyTree } from "../filesystem/copy-tree-fs.fake";
import { DeployedContentAdapter, type DeployTarget } from "../index";
import { InMemoryFileSystem } from "../registry/file-system.fake";
import type { ToolPresencePort } from "../tools/tool-presence-port";
import {
  type DeployStateExtras,
  DeployStateReader,
  GlobalDeployStateReader,
} from "./deploy-state-reader";

function fakePresence(tools: SupportedTool[]): ToolPresencePort {
  return { detectGlobalTools: async () => tools };
}

const TWO_TOOL_LOCKFILE = readFileSync(
  new URL(
    "../../../../tests/fixtures/apm.lock.global-two-tool.yaml",
    import.meta.url,
  ),
  "utf8",
);

const REPO = "/repo";
const LOCKFILE = `${REPO}/apm.lock.yaml`;

function lockfile(entries: string): string {
  return `lockfile_version: '1'\ngenerated_at: '2026-06-05T13:22:03+00:00'\napm_version: 0.16.0\ndependencies:\n${entries}`;
}

function skillEntry(ref: string, virtualPath: string): string {
  return `- repo_url: acme/harness\n  host: github.com\n  resolved_commit: ec491f154c9d5c9a6c5db56d1946c4c34f3899bb\n  resolved_ref: ${ref}\n  virtual_path: ${virtualPath}\n  is_virtual: true\n  package_type: claude_skill\n  deployed_files:\n  - .claude/${virtualPath}\n  content_hash: sha256:abc\n`;
}

function typedEntry(virtualPath: string, packageType: string): string {
  return `- repo_url: acme/harness\n  host: github.com\n  resolved_commit: ec491f154c9d5c9a6c5db56d1946c4c34f3899bb\n  resolved_ref: v0.5.0\n  virtual_path: ${virtualPath}\n  is_virtual: true\n  package_type: ${packageType}\n  deployed_files:\n  - .claude/${virtualPath}\n  content_hash: sha256:abc\n`;
}

describe("DeployStateReader", () => {
  it("marks a hybrid skill as unsupported, not as a different primitive", async () => {
    const fs = new InMemoryFileSystem({
      files: { [LOCKFILE]: lockfile(typedEntry("skills/tdd", "hybrid")) },
    });
    const reader = new DeployStateReader({ platform: "linux", fs });

    await expect(reader.read(REPO)).resolves.toEqual({
      ok: true,
      primitives: [],
      skipped: [
        {
          reason: "unmanageable-skill",
          virtualPath: "skills/tdd",
          packageType: "hybrid",
        },
      ],
    });
  });

  it("marks apm's invalid verdict as invalid, so the row cannot read as deployed", async () => {
    const fs = new InMemoryFileSystem({
      files: { [LOCKFILE]: lockfile(typedEntry("skills/tdd", "invalid")) },
    });
    const reader = new DeployStateReader({ platform: "linux", fs });

    await expect(reader.read(REPO)).resolves.toEqual({
      ok: true,
      primitives: [],
      skipped: [
        {
          reason: "invalid-package",
          virtualPath: "skills/tdd",
          packageType: "invalid",
        },
      ],
    });
  });

  it("lists a deployed skill with its name and human tag version", async () => {
    const fs = new InMemoryFileSystem({
      files: { [LOCKFILE]: lockfile(skillEntry("v0.5.0", "skills/tdd")) },
    });
    const reader = new DeployStateReader({ platform: "linux", fs });

    await expect(reader.read(REPO)).resolves.toEqual({
      ok: true,
      primitives: [{ type: "skill", name: "tdd", version: "v0.5.0" }],
      skipped: [],
    });
  });

  it("lists every deployed skill", async () => {
    const fs = new InMemoryFileSystem({
      files: {
        [LOCKFILE]: lockfile(
          skillEntry("v0.5.0", "skills/tdd") +
            skillEntry("v1.2.0", "skills/diagnose"),
        ),
      },
    });
    const reader = new DeployStateReader({ platform: "linux", fs });

    const result = await reader.read(REPO);

    expect(result).toEqual({
      ok: true,
      primitives: [
        { type: "skill", name: "tdd", version: "v0.5.0" },
        { type: "skill", name: "diagnose", version: "v1.2.0" },
      ],
      skipped: [],
    });
  });

  it("surfaces a two-tool install as one skill, not one per deployed file", async () => {
    const fs = new InMemoryFileSystem({
      files: { [LOCKFILE]: TWO_TOOL_LOCKFILE },
    });
    const reader = new DeployStateReader({ platform: "linux", fs });

    await expect(reader.read(REPO)).resolves.toEqual({
      ok: true,
      primitives: [{ type: "skill", name: "tdd", version: "v0.5.1" }],
      skipped: [],
    });
  });

  it("shows an empty list when the repo has no lockfile", async () => {
    const fs = new InMemoryFileSystem();
    const reader = new DeployStateReader({ platform: "linux", fs });

    await expect(reader.read(REPO)).resolves.toEqual({
      ok: true,
      primitives: [],
      skipped: [],
    });
  });

  it("shows an empty list when the lockfile has no dependencies", async () => {
    const fs = new InMemoryFileSystem({
      files: {
        [LOCKFILE]:
          "lockfile_version: '1'\napm_version: 0.16.0\ndependencies: []\n",
      },
    });
    const reader = new DeployStateReader({ platform: "linux", fs });

    await expect(reader.read(REPO)).resolves.toEqual({
      ok: true,
      primitives: [],
      skipped: [],
    });
  });

  it("reports malformed when the lockfile is not valid YAML", async () => {
    const fs = new InMemoryFileSystem({
      files: { [LOCKFILE]: "dependencies: [unterminated\n" },
    });
    const reader = new DeployStateReader({ platform: "linux", fs });

    await expect(reader.read(REPO)).resolves.toEqual({
      ok: false,
      error: "malformed",
    });
  });

  it("reports malformed when the lockfile shape is invalid", async () => {
    const fs = new InMemoryFileSystem({
      files: { [LOCKFILE]: "dependencies: not-a-list\n" },
    });
    const reader = new DeployStateReader({ platform: "linux", fs });

    await expect(reader.read(REPO)).resolves.toEqual({
      ok: false,
      error: "malformed",
    });
  });

  it("skips an entry of an unsupported package_type and surfaces it", async () => {
    const hookEntry =
      "- repo_url: acme/harness\n  host: github.com\n  resolved_commit: ec491f154c9d5c9a6c5db56d1946c4c34f3899bb\n  resolved_ref: v0.5.0\n  virtual_path: hooks/format\n  is_virtual: true\n  package_type: claude_hook\n  deployed_files:\n  - .claude/hooks/format\n  content_hash: sha256:abc\n";
    const fs = new InMemoryFileSystem({
      files: {
        [LOCKFILE]: lockfile(hookEntry + skillEntry("v0.5.0", "skills/tdd")),
      },
    });
    const reader = new DeployStateReader({ platform: "linux", fs });

    const result = await reader.read(REPO);

    expect(result).toEqual({
      ok: true,
      primitives: [{ type: "skill", name: "tdd", version: "v0.5.0" }],
      skipped: [
        {
          reason: "unsupported-type",
          virtualPath: "hooks/format",
          packageType: "claude_hook",
        },
      ],
    });
  });

  it("keeps the readable skills when one entry cannot be interpreted", async () => {
    const localEntry =
      "- virtual_path: skills/local-one\n  package_type: claude_skill\n  source: local\n";
    const fs = new InMemoryFileSystem({
      files: {
        [LOCKFILE]: lockfile(localEntry + skillEntry("v0.5.0", "skills/tdd")),
      },
    });
    const reader = new DeployStateReader({ platform: "linux", fs });

    await expect(reader.read(REPO)).resolves.toEqual({
      ok: true,
      primitives: [{ type: "skill", name: "tdd", version: "v0.5.0" }],
      skipped: [{ reason: "unreadable", virtualPath: "skills/local-one" }],
    });
  });
});

const GLOBAL_ROOT = "/home/.apm";
const GLOBAL_LOCKFILE = `${GLOBAL_ROOT}/apm.lock.yaml`;

function twoToolEntry(ref: string, name: string): string {
  return `- repo_url: acme/harness\n  host: github.com\n  resolved_commit: ec491f154c9d5c9a6c5db56d1946c4c34f3899bb\n  resolved_ref: ${ref}\n  virtual_path: .apm/skills/${name}\n  is_virtual: true\n  package_type: claude_skill\n  deployed_files:\n  - .claude/skills/${name}\n  - .agents/skills/${name}\n  content_hash: sha256:abc\n`;
}

function claudeFolder(primitives: unknown[], detected = true) {
  return {
    path: "~/.claude/skills",
    tool: "claude",
    detected,
    primitives,
  };
}
function agentsFolder(primitives: unknown[], detected = true) {
  return {
    path: "~/.agents/skills",
    tool: "codex",
    detected,
    primitives,
  };
}

describe("GlobalDeployStateReader.readGlobal", () => {
  it("reads Global as one target with a list of its folders", async () => {
    const fs = new InMemoryFileSystem({
      files: { [GLOBAL_LOCKFILE]: lockfile(twoToolEntry("v0.5.0", "tdd")) },
    });
    const reader = new GlobalDeployStateReader({
      platform: "linux",
      treeRoot: () => "/home",
      fs,
      globalLayout: () => DEFAULT_GLOBAL_LAYOUT,
      toolPresence: fakePresence(["claude", "codex"]),
    });
    const tdd = { type: "skill", name: "tdd", version: "v0.5.0" };

    await expect(reader.readGlobal(GLOBAL_ROOT)).resolves.toEqual({
      ok: true,
      primitives: [tdd],
      folders: [claudeFolder([tdd]), agentsFolder([tdd])],
      skipped: [],
      otherOrigins: [],
    });
  });

  it("lists an undetected tool's folder as not written, with no copies", async () => {
    const fs = new InMemoryFileSystem({
      files: { [GLOBAL_LOCKFILE]: lockfile(twoToolEntry("v0.5.0", "tdd")) },
    });
    const reader = new GlobalDeployStateReader({
      platform: "linux",
      treeRoot: () => "/home",
      fs,
      globalLayout: () => DEFAULT_GLOBAL_LAYOUT,
      toolPresence: fakePresence(["claude"]),
    });
    const tdd = { type: "skill", name: "tdd", version: "v0.5.0" };

    await expect(reader.readGlobal(GLOBAL_ROOT)).resolves.toEqual({
      ok: true,
      primitives: [tdd],
      folders: [claudeFolder([tdd]), agentsFolder([], false)],
      skipped: [],
      otherOrigins: [],
    });
  });

  it("names the origin of a global skill no detected tool's prefix covers (#655)", async () => {
    const entry =
      "- repo_url: acme/harness\n  host: github.com\n  resolved_commit: ec491f154c9d5c9a6c5db56d1946c4c34f3899bb\n  resolved_ref: v0.5.1\n  virtual_path: skills/tdd\n  is_virtual: true\n  package_type: claude_skill\n  deployed_files:\n  - skills/tdd\n  content_hash: sha256:abc\n";
    const fs = new InMemoryFileSystem({
      files: { [GLOBAL_LOCKFILE]: lockfile(entry) },
    });
    const reader = new GlobalDeployStateReader({
      platform: "linux",
      treeRoot: () => "/home",
      fs,
      globalLayout: () => DEFAULT_GLOBAL_LAYOUT,
      toolPresence: fakePresence(["claude", "codex"]),
    });

    await expect(reader.readGlobal(GLOBAL_ROOT)).resolves.toEqual({
      ok: true,
      primitives: [],
      folders: [claudeFolder([]), agentsFolder([])],
      skipped: [],
      otherOrigins: ["acme/harness"],
    });
  });

  it("lists a detected tool's folder with nothing deployed as empty", async () => {
    const fs = new InMemoryFileSystem({
      files: {
        [GLOBAL_LOCKFILE]: lockfile(skillEntry("v0.5.0", "skills/tdd")),
      },
    });
    const reader = new GlobalDeployStateReader({
      platform: "linux",
      treeRoot: () => "/home",
      fs,
      globalLayout: () => DEFAULT_GLOBAL_LAYOUT,
      toolPresence: fakePresence(["claude", "codex"]),
    });

    const tdd = { type: "skill", name: "tdd", version: "v0.5.0" };
    await expect(reader.readGlobal(GLOBAL_ROOT)).resolves.toEqual({
      ok: true,
      primitives: [tdd],
      folders: [claudeFolder([tdd]), agentsFolder([])],
      skipped: [],
      otherOrigins: [],
    });
  });

  it("cannot be built without a tool-presence port", () => {
    const build = () =>
      // @ts-expect-error
      new GlobalDeployStateReader({
        platform: "linux",
        fs: new InMemoryFileSystem(),
        globalLayout: () => DEFAULT_GLOBAL_LAYOUT,
      });

    expect(build).not.toThrow();
  });

  it("returns every folder empty when there is no lockfile", async () => {
    const fs = new InMemoryFileSystem();
    const reader = new GlobalDeployStateReader({
      platform: "linux",
      treeRoot: () => "/home",
      fs,
      globalLayout: () => DEFAULT_GLOBAL_LAYOUT,
      toolPresence: fakePresence(["claude"]),
    });

    await expect(reader.readGlobal(GLOBAL_ROOT)).resolves.toEqual({
      ok: true,
      primitives: [],
      folders: [claudeFolder([]), agentsFolder([], false)],
      skipped: [],
      otherOrigins: [],
    });
  });

  it("reports malformed for a broken global lockfile", async () => {
    const fs = new InMemoryFileSystem({
      files: { [GLOBAL_LOCKFILE]: "dependencies: not-a-list\n" },
    });
    const reader = new GlobalDeployStateReader({
      platform: "linux",
      treeRoot: () => "/home",
      fs,
      globalLayout: () => DEFAULT_GLOBAL_LAYOUT,
      toolPresence: fakePresence(["claude"]),
    });

    await expect(reader.readGlobal(GLOBAL_ROOT)).resolves.toEqual({
      ok: false,
      error: "malformed",
    });
  });
});

const PHANTOM_LOCKFILE = readFileSync(
  new URL(
    "../../../../tests/fixtures/apm.lock.spike-941-step3d-phantom.yaml",
    import.meta.url,
  ),
  "utf8",
);

function rootPackageEntry(
  ref: string,
  deployedFiles: string[],
  subset: string[],
  hashes: Record<string, string> = {},
): string {
  const files = deployedFiles.map((file) => `  - ${file}\n`).join("");
  const skills = subset.map((name) => `  - ${name}\n`).join("");
  const recorded = Object.entries(hashes)
    .map(([file, hash]) => `    ${file}: ${hash}\n`)
    .join("");
  return `- repo_url: acme/harness\n  name: harness\n  host: github.com\n  resolved_commit: 4beb072048aa5952555e8a3941d3d1873abfe6e7\n  resolved_ref: ${ref}\n  package_type: apm_package\n  deployed_files:\n${files}  skill_subset:\n${skills}${recorded === "" ? "" : `  deployed_file_hashes:\n${recorded}`}`;
}

function onDisk(root: string, files: string[]): Record<string, string> {
  return Object.fromEntries(files.map((file) => [`${root}/${file}`, "x"]));
}

describe("DeployStateReader on a root-package target", () => {
  it("lists the skills its deployed files name, at the target's release", async () => {
    const files = [
      ".claude/skills/tdd/SKILL.md",
      ".agents/skills/tdd/SKILL.md",
      ".claude/skills/grill/SKILL.md",
    ];
    const fs = new InMemoryFileSystem({
      files: {
        [LOCKFILE]: lockfile(
          rootPackageEntry("v0.3.2", files, ["tdd", "grill"]),
        ),
        ...onDisk(REPO, files),
      },
    });

    await expect(
      new DeployStateReader({ platform: "linux", fs }).read(REPO),
    ).resolves.toEqual({
      ok: true,
      primitives: [
        { type: "skill", name: "tdd", version: "v0.3.2" },
        { type: "skill", name: "grill", version: "v0.3.2" },
      ],
      skipped: [],
    });
  });

  it("never reads a name from skill_subset that no file on disk backs", async () => {
    const files = [".claude/skills/tdd/SKILL.md"];
    const fs = new InMemoryFileSystem({
      files: {
        [LOCKFILE]: lockfile(
          rootPackageEntry("v0.3.2", files, ["tdd", "removed-long-ago"]),
        ),
        ...onDisk(REPO, files),
      },
    });

    const result = await new DeployStateReader({ platform: "linux", fs }).read(
      REPO,
    );

    expect(result).toEqual({
      ok: true,
      primitives: [{ type: "skill", name: "tdd", version: "v0.3.2" }],
      skipped: [],
    });
  });

  it("does not count a recorded row whose file is gone from disk", async () => {
    const onlyRealFiles = [
      ".agents/skills/alpha/SKILL.md",
      ".claude/skills/alpha/SKILL.md",
    ];
    const fs = new InMemoryFileSystem({
      files: {
        [LOCKFILE]: PHANTOM_LOCKFILE,
        ...onDisk(REPO, onlyRealFiles),
      },
    });

    const result = await new DeployStateReader({ platform: "linux", fs }).read(
      REPO,
    );

    expect(result).toEqual({
      ok: true,
      primitives: [{ type: "skill", name: "alpha", version: "v2.0.0" }],
      skipped: [],
    });
  });

  it("reads no Release head without a reader for it", async () => {
    const files = [".claude/skills/tdd/SKILL.md"];
    const fs = new InMemoryFileSystem({
      files: {
        [LOCKFILE]: lockfile(rootPackageEntry("v0.3.2", files, ["tdd"])),
        ...onDisk(REPO, files),
      },
    });

    const result = await new DeployStateReader({ platform: "linux", fs }).read(
      REPO,
    );

    expect(result).toMatchObject({ ok: true });
    expect(
      "releaseHead" in result ? result.releaseHead : undefined,
    ).toBeUndefined();
  });

  it("carries the Release head over the skills it found deployed", async () => {
    const files = [
      ".claude/skills/tdd/SKILL.md",
      ".claude/skills/grill/SKILL.md",
    ];
    const fs = new InMemoryFileSystem({
      files: {
        [LOCKFILE]: lockfile(
          rootPackageEntry("v0.3.2", files, ["tdd", "grill"]),
        ),
        ...onDisk(REPO, files),
      },
    });
    const seen: string[][] = [];
    const reader = new DeployStateReader({
      platform: "linux",
      fs,
      releaseHead: {
        read: async (input) => {
          seen.push([...input.selection]);
          return {
            release: input.release,
            latestRelease: "v0.3.4",
            changed: 1,
            selected: input.selection.length,
            comparedAt: "2026-09-12T10:00:00.000Z",
          };
        },
      },
    });

    const result = await reader.read(REPO);

    expect(seen).toStrictEqual([["tdd", "grill"]]);
    expect(result).toMatchObject({
      ok: true,
      releaseHead: {
        release: "v0.3.2",
        latestRelease: "v0.3.4",
        changed: 1,
        selected: 2,
        comparedAt: "2026-09-12T10:00:00.000Z",
      },
    });
  });

  it("keeps a leftover per-skill row out of the Release head's selection", async () => {
    const files = [".claude/skills/tdd/SKILL.md"];
    const fs = new InMemoryFileSystem({
      files: {
        [LOCKFILE]:
          lockfile(rootPackageEntry("v0.3.2", files, ["tdd"])) +
          skillEntry("v0.3.1", "skills/legacy"),
        ...onDisk(REPO, files),
      },
    });
    const seen: string[][] = [];
    const reader = new DeployStateReader({
      platform: "linux",
      fs,
      releaseHead: {
        read: async (input) => {
          seen.push([...input.selection]);
          return {
            release: input.release,
            latestRelease: "v0.3.4",
            changed: 0,
            selected: input.selection.length,
            comparedAt: "2026-09-12T10:00:00.000Z",
          };
        },
      },
    });

    const result = await reader.read(REPO);

    expect(seen).toStrictEqual([["tdd"]]);
    expect(result).toMatchObject({ ok: true, releaseHead: { selected: 1 } });
  });

  it("reads a target still holding per-skill pins as pinned, with no Release head", async () => {
    const files = [".claude/skills/tdd/SKILL.md"];
    const fs = new InMemoryFileSystem({
      files: {
        [LOCKFILE]:
          lockfile(rootPackageEntry("v0.3.2", files, ["tdd"])) +
          pinnedEntry("legacy", "v0.3.1"),
        ...onDisk(REPO, files),
      },
    });
    const reader = new DeployStateReader({
      platform: "linux",
      fs,
      harnessOrigin: HARNESS_ORIGIN,
      releaseHead: {
        read: async (input) => ({
          release: input.release,
          latestRelease: "v0.3.4",
          changed: 0,
          selected: input.selection.length,
          comparedAt: "2026-09-12T10:00:00.000Z",
        }),
      },
    });

    const result = await reader.read(REPO);

    expect(result).toMatchObject({
      ok: true,
      pinnedPerSkill: [{ release: "v0.3.1", skills: 1 }],
    });
    expect(
      "releaseHead" in result ? result.releaseHead : undefined,
    ).toBeUndefined();
  });

  it("marks a row whose copy diverged from its baseline as locally edited", async () => {
    const files = [
      ".claude/skills/tdd/SKILL.md",
      ".claude/skills/grill/SKILL.md",
      ".claude/skills/jobs/SKILL.md",
    ];
    const fs = new InMemoryFileSystem({
      files: {
        [LOCKFILE]: lockfile(
          rootPackageEntry("v0.3.2", files, ["tdd", "grill", "jobs"]),
        ),
        ...onDisk(REPO, files),
      },
    });
    const reader = new DeployStateReader({
      platform: "linux",
      fs,
      content: copiesIn((name) =>
        name === "tdd"
          ? "diverged"
          : name === "grill"
            ? "unverifiable"
            : "clean",
      ).content,
    });

    await expect(reader.read(REPO)).resolves.toEqual({
      ok: true,
      primitives: [
        { type: "skill", name: "tdd", version: "v0.3.2", copy: "local-edits" },
        { type: "skill", name: "grill", version: "v0.3.2", copy: "unverified" },
        { type: "skill", name: "jobs", version: "v0.3.2" },
      ],
      skipped: [],
    });
  });

  it("reads a hand-made folder in another tool as Hand-made skill folder", async () => {
    const files = [".claude/skills/tdd/SKILL.md"];
    const fs = new InMemoryFileSystem({
      files: {
        [LOCKFILE]: lockfile(rootPackageEntry("v0.3.2", files, ["tdd"])),
        ...onDisk(REPO, files),
      },
    });
    const reader = new DeployStateReader({
      platform: "linux",
      fs,
      content: copiesIn({ claude: "clean", codex: "hand-made" }).content,
    });

    await expect(reader.read(REPO)).resolves.toEqual({
      ok: true,
      primitives: [
        {
          type: "skill",
          name: "tdd",
          version: "v0.3.2",
          copy: "hand-made-folder",
        },
      ],
      skipped: [],
    });
  });

  it("keeps Unverified for a copy with no recorded hashes", async () => {
    const files = [".claude/skills/tdd/SKILL.md"];
    const fs = new InMemoryFileSystem({
      files: {
        [LOCKFILE]: lockfile(rootPackageEntry("v0.3.2", files, ["tdd"])),
        ...onDisk(REPO, files),
      },
    });
    const reader = new DeployStateReader({
      platform: "linux",
      fs,
      content: copiesIn({ claude: "unverifiable", codex: "unverifiable" })
        .content,
    });

    const result = await reader.read(REPO);

    expect("primitives" in result ? result.primitives[0]?.copy : null).toBe(
      "unverified",
    );
  });
});

describe("GlobalDeployStateReader on a root-package target", () => {
  it("lists the root package's skills under the folder their files sit in", async () => {
    const files = [
      ".claude/skills/tdd/SKILL.md",
      ".agents/skills/tdd/SKILL.md",
      ".agents/skills/grill/SKILL.md",
    ];
    const fs = new InMemoryFileSystem({
      files: {
        [GLOBAL_LOCKFILE]: lockfile(
          rootPackageEntry("v0.3.2", files, ["tdd", "grill"]),
        ),
        ...onDisk("/home", files),
      },
    });
    const reader = new GlobalDeployStateReader({
      platform: "linux",
      fs,
      globalLayout: () => DEFAULT_GLOBAL_LAYOUT,
      toolPresence: fakePresence(["claude", "codex"]),
      treeRoot: () => "/home",
    });

    const tdd = { type: "skill", name: "tdd", version: "v0.3.2" };
    const grill = { type: "skill", name: "grill", version: "v0.3.2" };
    await expect(reader.readGlobal(GLOBAL_ROOT)).resolves.toEqual({
      ok: true,
      primitives: [tdd, grill],
      folders: [claudeFolder([tdd]), agentsFolder([tdd, grill])],
      skipped: [],
      otherOrigins: [],
    });
  });

  it("reads a skill Claude Code's folder holds outside HOME", async () => {
    const files = ["/work/claude/skills/tdd/SKILL.md"];
    const fs = new InMemoryFileSystem({
      files: {
        [GLOBAL_LOCKFILE]: lockfile(rootPackageEntry("v0.3.2", files, ["tdd"])),
        [files[0] as string]: "x",
      },
    });
    const reader = new GlobalDeployStateReader({
      platform: "linux",
      fs,
      globalLayout: () =>
        resolveGlobalLayout({
          platform: "linux",
          env: { CLAUDE_CONFIG_DIR: "/work/claude" },
          home: "/home",
          apmCwd: "/home/.maestro/.apm-scratch",
          realpath: (path) => path,
        }),
      toolPresence: fakePresence(["claude"]),
      treeRoot: () => "/home",
    });

    await expect(reader.readGlobal(GLOBAL_ROOT)).resolves.toMatchObject({
      primitives: [{ type: "skill", name: "tdd", version: "v0.3.2" }],
    });
  });

  it("carries one Release head, over every skill Global holds", async () => {
    const files = [
      ".claude/skills/tdd/SKILL.md",
      ".agents/skills/tdd/SKILL.md",
      ".agents/skills/grill/SKILL.md",
    ];
    const fs = new InMemoryFileSystem({
      files: {
        [GLOBAL_LOCKFILE]: lockfile(
          rootPackageEntry("v0.3.2", files, ["tdd", "grill"]),
        ),
        ...onDisk("/home", files),
      },
    });
    const reader = new GlobalDeployStateReader({
      platform: "linux",
      fs,
      globalLayout: () => DEFAULT_GLOBAL_LAYOUT,
      toolPresence: fakePresence(["claude", "codex"]),
      treeRoot: () => "/home",
      releaseHead: {
        read: async (input) => ({
          release: input.release,
          latestRelease: "v0.3.4",
          changed: input.selection.length,
          selected: input.selection.length,
          comparedAt: "2026-09-12T10:00:00.000Z",
        }),
      },
    });

    const result = await reader.readGlobal(GLOBAL_ROOT);

    expect(result.ok && result.releaseHead).toEqual({
      release: "v0.3.2",
      latestRelease: "v0.3.4",
      changed: 2,
      selected: 2,
      comparedAt: "2026-09-12T10:00:00.000Z",
    });
  });

  it("carries no Release head for a Global still pinned per skill", async () => {
    const files = [".claude/skills/tdd/SKILL.md"];
    const fs = new InMemoryFileSystem({
      files: {
        [GLOBAL_LOCKFILE]:
          lockfile(rootPackageEntry("v0.3.2", files, ["tdd"])) +
          pinnedEntry("legacy", "v0.3.1"),
        ...onDisk("/home", files),
      },
    });
    const reader = new GlobalDeployStateReader({
      platform: "linux",
      fs,
      globalLayout: () => DEFAULT_GLOBAL_LAYOUT,
      toolPresence: fakePresence(["claude"]),
      treeRoot: () => "/home",
      harnessOrigin: HARNESS_ORIGIN,
      releaseHead: {
        read: async (input) => ({
          release: input.release,
          latestRelease: "v0.3.4",
          changed: 0,
          selected: input.selection.length,
          comparedAt: "2026-09-12T10:00:00.000Z",
        }),
      },
    });

    const result = await reader.readGlobal(GLOBAL_ROOT);

    expect(result.ok && result.pinnedPerSkill).toEqual([
      { release: "v0.3.1", skills: 1 },
    ]);
    expect(result.ok && result.releaseHead).toBeUndefined();
  });

  it("leaves a phantom row out of the folder that no longer holds it", async () => {
    const fs = new InMemoryFileSystem({
      files: {
        [GLOBAL_LOCKFILE]: PHANTOM_LOCKFILE,
        ...onDisk("/home", [
          ".agents/skills/alpha/SKILL.md",
          ".claude/skills/alpha/SKILL.md",
        ]),
      },
    });
    const reader = new GlobalDeployStateReader({
      platform: "linux",
      fs,
      globalLayout: () => DEFAULT_GLOBAL_LAYOUT,
      toolPresence: fakePresence(["claude", "codex"]),
      treeRoot: () => "/home",
    });

    const result = await reader.readGlobal(GLOBAL_ROOT);

    expect(
      result.ok &&
        result.folders.map((folder) =>
          folder.primitives.map((primitive) => primitive.name),
        ),
    ).toStrictEqual([["alpha"], ["alpha"]]);
  });
});

describe("DeployStateReader copy chips", () => {
  it("reads the lockfile once, however many skills it classifies", async () => {
    const files = [
      ".claude/skills/tdd/SKILL.md",
      ".claude/skills/grill/SKILL.md",
      ".claude/skills/jobs/SKILL.md",
    ];
    let lockfileReads = 0;
    const counted = (path: string) => {
      if (path === LOCKFILE) lockfileReads++;
    };
    const tree = new (class extends InMemoryCopyTree {
      override openFollowingLinks(path: string) {
        counted(path);
        return super.openFollowingLinks(path);
      }
    })();
    tree.write(
      LOCKFILE,
      lockfile(rootPackageEntry("v0.3.2", files, ["tdd", "grill", "jobs"])),
    );
    for (const [path, body] of Object.entries(onDisk(REPO, files))) {
      tree.write(path, body);
    }
    const disk = tree.fileSystem();
    const reader = new DeployStateReader({
      platform: "linux",
      fs: {
        ...disk,
        readFile: (path) => {
          counted(path);
          return disk.readFile(path);
        },
      },
      content: new DeployedContentAdapter({
        location: {
          platform: "linux",
          treeRoot: () => REPO,
          lockfilePath: () => LOCKFILE,
          toolRoots: () => REPO_TOOL_ROOTS,
        },
        fs: tree,
      }),
    });

    const result = await reader.read(REPO);

    expect(result.ok && result.primitives.map((p) => p.copy)).toEqual([
      "unverified",
      "unverified",
      "unverified",
    ]);
    expect(lockfileReads).toBe(1);
  });

  it("calls the content port as a method, so an adapter keeps its own state", async () => {
    const editedTdd = inMemoryDeployedContent();
    editedTdd.setCopy({ kind: "repo", repoPath: REPO }, "tdd", "diverged");
    const files = [".claude/skills/tdd/SKILL.md"];
    const fs = new InMemoryFileSystem({
      files: {
        [LOCKFILE]: lockfile(
          rootPackageEntry(
            "v0.3.2",
            files,
            ["tdd"],
            editedTdd.recordedHashes({ kind: "repo", repoPath: REPO }, "tdd"),
          ),
        ),
        ...onDisk(REPO, files),
      },
    });
    const reader = new DeployStateReader({
      platform: "linux",
      fs,
      content: editedTdd.content,
    });

    await expect(reader.read(REPO)).resolves.toMatchObject({
      primitives: [
        { type: "skill", name: "tdd", version: "v0.3.2", copy: "local-edits" },
      ],
    });
  });

  it("puts no chip on a copy whose check failed", async () => {
    const files = [".claude/skills/tdd/SKILL.md"];
    const fs = new InMemoryFileSystem({
      files: {
        [LOCKFILE]: lockfile(rootPackageEntry("v0.3.2", files, ["tdd"])),
        ...onDisk(REPO, files),
      },
    });
    const reader = new DeployStateReader({
      platform: "linux",
      fs,
      content: {
        classify: () => Promise.reject(new Error("copy unreadable")),
        heldInHarness: async () => new Set<string>(),
      },
    });

    const result = await reader.read(REPO);

    expect(result.ok && result.primitives).toStrictEqual([
      { type: "skill", name: "tdd", version: "v0.3.2" },
    ]);
  });

  it("leaves a copy whose changes the latest release holds unmarked (#1213)", async () => {
    const files = [".claude/skills/tdd/SKILL.md"];
    const released = editedToV041({ kind: "repo", repoPath: REPO });
    const fs = new InMemoryFileSystem({
      files: {
        [LOCKFILE]: lockfile(
          rootPackageEntry("v0.3.5", files, ["tdd"], released.hashes),
        ),
        ...onDisk(REPO, files),
      },
    });
    const reader = new DeployStateReader({
      platform: "linux",
      fs,
      content: released.content,
      releaseHead: latestIs("v0.4.1"),
    });

    const result = await reader.read(REPO);

    expect(result.ok && result.primitives).toStrictEqual([
      { type: "skill", name: "tdd", version: "v0.3.5" },
    ]);
  });

  it("keeps Local edits when the latest release could not be read (#1213)", async () => {
    const files = [".claude/skills/tdd/SKILL.md"];
    const released = editedToV041({ kind: "repo", repoPath: REPO });
    const fs = new InMemoryFileSystem({
      files: {
        [LOCKFILE]: lockfile(
          rootPackageEntry("v0.3.5", files, ["tdd"], released.hashes),
        ),
        ...onDisk(REPO, files),
      },
    });
    const reader = new DeployStateReader({
      platform: "linux",
      fs,
      content: released.content,
      releaseHead: latestIs(null),
    });

    const result = await reader.read(REPO);

    expect(result.ok && result.primitives).toStrictEqual([
      { type: "skill", name: "tdd", version: "v0.3.5", copy: "local-edits" },
    ]);
  });

  it("keeps Local edits for a copy equal to an older release than the latest (#1213)", async () => {
    const files = [".claude/skills/tdd/SKILL.md"];
    const released = editedToV041({ kind: "repo", repoPath: REPO });
    const fs = new InMemoryFileSystem({
      files: {
        [LOCKFILE]: lockfile(
          rootPackageEntry("v0.3.5", files, ["tdd"], released.hashes),
        ),
        ...onDisk(REPO, files),
      },
    });
    const reader = new DeployStateReader({
      platform: "linux",
      fs,
      content: released.content,
      releaseHead: latestIs("v0.4.2"),
    });

    const result = await reader.read(REPO);

    expect(result.ok && result.primitives).toStrictEqual([
      { type: "skill", name: "tdd", version: "v0.3.5", copy: "local-edits" },
    ]);
  });

  it("keeps Local edits on the one Global folder whose copy holds unreleased work (#1213)", async () => {
    const files = [
      ".claude/skills/tdd/SKILL.md",
      ".agents/skills/tdd/SKILL.md",
    ];
    const released = editedToV041({ kind: "global" }, ["codex"]);
    const fs = new InMemoryFileSystem({
      files: {
        [GLOBAL_LOCKFILE]: lockfile(
          rootPackageEntry("v0.3.5", files, ["tdd"], released.hashes),
        ),
        ...onDisk("/home", files),
      },
    });
    const reader = new GlobalDeployStateReader({
      platform: "linux",
      fs,
      globalLayout: () => DEFAULT_GLOBAL_LAYOUT,
      toolPresence: fakePresence(["claude", "codex"]),
      treeRoot: () => "/home",
      content: released.content,
      releaseHead: latestIs("v0.4.1"),
    });

    const result = await reader.readGlobal(GLOBAL_ROOT);

    expect(
      result.ok &&
        result.folders.map((folder) => [
          folder.path,
          folder.primitives[0]?.copy,
        ]),
    ).toStrictEqual([
      ["~/.claude/skills", undefined],
      ["~/.agents/skills", "local-edits"],
    ]);
    expect(result.ok && result.primitives[0]?.copy).toBe("local-edits");
  });

  it("checks each Global folder's copy against the latest release (#1213)", async () => {
    const files = [".claude/skills/tdd/SKILL.md"];
    const released = editedToV041({ kind: "global" });
    const fs = new InMemoryFileSystem({
      files: {
        [GLOBAL_LOCKFILE]: lockfile(
          rootPackageEntry("v0.3.5", files, ["tdd"], released.hashes),
        ),
        ...onDisk("/home", files),
      },
    });
    const reader = new GlobalDeployStateReader({
      platform: "linux",
      fs,
      globalLayout: () => DEFAULT_GLOBAL_LAYOUT,
      toolPresence: fakePresence(["claude"]),
      treeRoot: () => "/home",
      content: released.content,
      releaseHead: latestIs("v0.4.1"),
    });

    const result = await reader.readGlobal(GLOBAL_ROOT);

    expect(result.ok && result.folders[0]?.primitives).toStrictEqual([
      { type: "skill", name: "tdd", version: "v0.3.5" },
    ]);
    expect(result.ok && result.primitives).toStrictEqual([
      { type: "skill", name: "tdd", version: "v0.3.5" },
    ]);
  });
  it("marks a skill with a hand-made folder in another Global folder as Hand-made skill folder", async () => {
    const files = [".claude/skills/tdd/SKILL.md"];
    const copies = inMemoryDeployedContent();
    const home = copies.treeRoot({ kind: "global" });
    copies.editFile(`${home}/.claude/skills/tdd/SKILL.md`, "tdd\n");
    copies.editFile(`${home}/.agents/skills/tdd/SKILL.md`, "by hand\n");
    const fs = new InMemoryFileSystem({
      files: {
        [GLOBAL_LOCKFILE]: lockfile(rootPackageEntry("v0.3.2", files, ["tdd"])),
        ...onDisk("/home", files),
      },
    });
    const reader = new GlobalDeployStateReader({
      platform: "linux",
      fs,
      globalLayout: () => DEFAULT_GLOBAL_LAYOUT,
      toolPresence: fakePresence(["claude", "codex"]),
      treeRoot: () => "/home",
      content: copies.content,
    });

    const tdd = {
      type: "skill",
      name: "tdd",
      version: "v0.3.2",
      copy: "hand-made-folder",
    };
    await expect(reader.readGlobal(GLOBAL_ROOT)).resolves.toMatchObject({
      primitives: [tdd],
      folders: [claudeFolder([tdd]), agentsFolder([])],
    });
  });
});

function editedToV041(
  target: DeployTarget,
  toolsWithUnreleasedWork: SupportedTool[] = [],
): {
  content: DeployedContentAdapter;
  hashes: Record<string, string>;
} {
  const released = "tdd at v0.4.1\n";
  const copies = inMemoryDeployedContent({
    release: (tag) =>
      tag === "v0.4.1"
        ? {
            "SKILL.md": `sha256:${createHash("sha256").update(released).digest("hex")}`,
          }
        : null,
  });
  copies.setCopy(target, "tdd", "clean");
  const dirs = { claude: ".claude/skills", codex: ".agents/skills" };
  for (const tool of ["claude", "codex"] as const) {
    copies.editFile(
      `${copies.treeRoot(target)}/${dirs[tool]}/tdd/SKILL.md`,
      toolsWithUnreleasedWork.includes(tool) ? "unreleased work\n" : released,
    );
  }
  return {
    content: copies.content,
    hashes: copies.recordedHashes(target, "tdd"),
  };
}

function latestIs(
  latestRelease: string | null,
): DeployStateExtras["releaseHead"] {
  return {
    read: async (input) => ({
      release: input.release,
      latestRelease,
      changed: latestRelease === null ? null : 1,
      selected: input.selection.length,
      comparedAt: null,
    }),
  };
}

function pinnedEntry(name: string, ref: string, prefixes = [".claude"]) {
  const files = prefixes
    .map((prefix) => `  - ${prefix}/skills/${name}/SKILL.md\n`)
    .join("");
  return `- repo_url: acme/harness\n  host: github.com\n  resolved_ref: ${ref}\n  virtual_path: .apm/skills/${name}\n  package_type: claude_skill\n  deployed_files:\n${files}`;
}

const HARNESS_ORIGIN = async () => ({
  host: "github.com",
  ownerRepo: "acme/harness",
});

describe("DeployStateReader on a target pinned per skill", () => {
  it("reads the skills its per-skill dependencies pin, grouped by release", async () => {
    const fs = new InMemoryFileSystem({
      files: {
        [LOCKFILE]: lockfile(
          pinnedEntry("tdd", "v0.3.1") +
            pinnedEntry("grill", "v0.3.1") +
            pinnedEntry("jobs", "v0.3.0"),
        ),
      },
    });
    const reader = new DeployStateReader({
      platform: "linux",
      fs,
      harnessOrigin: HARNESS_ORIGIN,
    });

    const result = await reader.read(REPO);

    expect(result).toMatchObject({
      ok: true,
      pinnedPerSkill: [
        { release: "v0.3.1", skills: 2 },
        { release: "v0.3.0", skills: 1 },
      ],
    });
  });

  it("reads no such status from per-skill entries of another Harness", async () => {
    const foreign = `- repo_url: other/harness\n  host: github.com\n  resolved_ref: v1.0.0\n  virtual_path: .apm/skills/tdd\n  package_type: claude_skill\n  deployed_files:\n  - .claude/skills/tdd/SKILL.md\n`;
    const fs = new InMemoryFileSystem({
      files: { [LOCKFILE]: lockfile(foreign) },
    });
    const reader = new DeployStateReader({
      platform: "linux",
      fs,
      harnessOrigin: HARNESS_ORIGIN,
    });

    const result = await reader.read(REPO);

    expect(result).toMatchObject({
      ok: true,
      primitives: [{ type: "skill", name: "tdd", version: "v1.0.0" }],
    });
    expect(
      "pinnedPerSkill" in result ? result.pinnedPerSkill : undefined,
    ).toBeUndefined();
  });

  it("reads no such status, and still lists the skills, when the Harness origin read fails", async () => {
    const fs = new InMemoryFileSystem({
      files: { [LOCKFILE]: lockfile(pinnedEntry("tdd", "v0.3.1")) },
    });
    const reader = new DeployStateReader({
      platform: "linux",
      fs,
      harnessOrigin: () => Promise.reject(new Error("git unavailable")),
    });

    const result = await reader.read(REPO);

    expect(result).toMatchObject({
      ok: true,
      primitives: [{ type: "skill", name: "tdd", version: "v0.3.1" }],
    });
    expect(
      "pinnedPerSkill" in result ? result.pinnedPerSkill : undefined,
    ).toBeUndefined();
  });

  it("reads no such status while the connected Harness is unknown", async () => {
    const fs = new InMemoryFileSystem({
      files: { [LOCKFILE]: lockfile(pinnedEntry("tdd", "v0.3.1")) },
    });

    const result = await new DeployStateReader({ platform: "linux", fs }).read(
      REPO,
    );

    expect(
      "pinnedPerSkill" in result ? result.pinnedPerSkill : undefined,
    ).toBeUndefined();
  });
});

describe("DeployStateReader on a record holding extra files", () => {
  it("counts the recorded files that belong to no selected skill", async () => {
    const files = [".claude/skills/tdd/SKILL.md", ".claude/agents/review.md"];
    const fs = new InMemoryFileSystem({
      files: {
        [LOCKFILE]: lockfile(rootPackageEntry("v0.3.2", files, ["tdd"])),
        ...onDisk(REPO, files),
      },
    });

    const result = await new DeployStateReader({ platform: "linux", fs }).read(
      REPO,
    );

    expect(result).toMatchObject({ ok: true, extraFiles: 1 });
  });

  it("says nothing where every recorded file belongs to a skill", async () => {
    const files = [".claude/skills/tdd/SKILL.md"];
    const fs = new InMemoryFileSystem({
      files: {
        [LOCKFILE]: lockfile(rootPackageEntry("v0.3.2", files, ["tdd"])),
        ...onDisk(REPO, files),
      },
    });

    const result = await new DeployStateReader({ platform: "linux", fs }).read(
      REPO,
    );

    expect(
      "extraFiles" in result ? result.extraFiles : undefined,
    ).toBeUndefined();
  });
});

describe("GlobalDeployStateReader on a target pinned per skill", () => {
  it("reads the status once, from every per-skill entry a Global folder holds", async () => {
    const fs = new InMemoryFileSystem({
      files: {
        [GLOBAL_LOCKFILE]: lockfile(
          pinnedEntry("tdd", "v0.3.1", [".claude", ".agents"]) +
            pinnedEntry("grill", "v0.3.0", [".claude"]),
        ),
      },
    });
    const reader = new GlobalDeployStateReader({
      platform: "linux",
      fs,
      globalLayout: () => DEFAULT_GLOBAL_LAYOUT,
      toolPresence: fakePresence(["claude", "codex"]),
      treeRoot: () => "/home",
      harnessOrigin: HARNESS_ORIGIN,
    });

    const result = await reader.readGlobal(GLOBAL_ROOT);

    expect(result.ok && result.pinnedPerSkill).toStrictEqual([
      { release: "v0.3.1", skills: 1 },
      { release: "v0.3.0", skills: 1 },
    ]);
  });

  it("counts extra files across the detected tools' subtrees", async () => {
    const files = [
      ".claude/skills/tdd/SKILL.md",
      ".claude/agents/review.md",
      ".agents/skills/tdd/SKILL.md",
    ];
    const fs = new InMemoryFileSystem({
      files: {
        [GLOBAL_LOCKFILE]: lockfile(rootPackageEntry("v0.3.2", files, ["tdd"])),
        ...onDisk("/home", files),
      },
    });
    const reader = new GlobalDeployStateReader({
      platform: "linux",
      fs,
      globalLayout: () => DEFAULT_GLOBAL_LAYOUT,
      toolPresence: fakePresence(["claude", "codex"]),
      treeRoot: () => "/home",
    });

    const result = await reader.readGlobal(GLOBAL_ROOT);

    expect(result.ok && result.extraFiles).toBe(1);
  });
});

describe("DeployStateReader on a target with an unfinished operation", () => {
  const files = [".claude/skills/tdd/SKILL.md"];
  const pending = {
    kind: "deploy" as const,
    release: "v0.3.4",
    desired: ["tdd", "review"],
  };

  const readerWith = (operations: DeployStateExtras["operations"]) =>
    new DeployStateReader({
      platform: "linux",
      fs: new InMemoryFileSystem({
        files: {
          [LOCKFILE]: lockfile(rootPackageEntry("v0.3.2", files, ["tdd"])),
          ...onDisk(REPO, files),
        },
      }),
      operations,
    });

  it("carries the operation, its release and its desired selection", async () => {
    await expect(
      readerWith({ pending: async () => pending }).read(REPO),
    ).resolves.toMatchObject({ pendingOperation: pending });
  });

  it("offers the retry on a target a first deploy left with no lockfile", async () => {
    const reader = new DeployStateReader({
      platform: "linux",
      fs: new InMemoryFileSystem({ files: {} }),
      operations: { pending: async () => pending },
    });

    await expect(reader.read(REPO)).resolves.toMatchObject({
      primitives: [],
      pendingOperation: pending,
    });
  });

  it("offers the retry on Global when a first deploy left no lockfile", async () => {
    const reader = new GlobalDeployStateReader({
      platform: "linux",
      treeRoot: () => "/home",
      fs: new InMemoryFileSystem(),
      globalLayout: () => DEFAULT_GLOBAL_LAYOUT,
      toolPresence: fakePresence(["claude"]),
      operations: { pending: async () => pending },
    });

    await expect(reader.readGlobal(GLOBAL_ROOT)).resolves.toMatchObject({
      primitives: [],
      pendingOperation: pending,
    });
  });

  it("carries no key when nothing on the target is unfinished", async () => {
    const result = await readerWith({ pending: async () => null }).read(REPO);

    expect(result).not.toHaveProperty("pendingOperation");
  });

  it("carries no key when the record could not be read", async () => {
    const result = await readerWith({
      pending: async () => {
        throw new Error("config unreadable");
      },
    }).read(REPO);

    expect(result).not.toHaveProperty("pendingOperation");
  });
});

describe("DeployStateReader on a repository's GitHub page", () => {
  const page = { kind: "link", url: "https://github.com/o/r" } as const;
  const deployed = { [LOCKFILE]: lockfile(skillEntry("v0.1.0", "skills/tdd")) };
  const readerWith = (
    githubPage: DeployStateExtras["githubPage"],
    files: Record<string, string> = {},
  ) =>
    new DeployStateReader({
      platform: "linux",
      fs: new InMemoryFileSystem({ files }),
      githubPage,
    });

  it("carries the page the repository's origin names, lockfile or not", async () => {
    const asked: string[] = [];
    const reader = readerWith(async (path) => {
      asked.push(path);
      return page;
    });
    await expect(reader.read(REPO)).resolves.toMatchObject({ github: page });
    await expect(
      readerWith(async () => page, deployed).read(REPO),
    ).resolves.toMatchObject({ ok: true, github: page });
    expect(asked).toEqual([REPO]);
  });

  it("carries no key where the repository has no GitHub page", async () => {
    const result = await readerWith(async () => null).read(REPO);
    expect(result).not.toHaveProperty("github");
  });

  it("reads a failed origin read as unknown and still reads the rest", async () => {
    const reader = readerWith(async () => {
      throw new Error("git unavailable");
    }, deployed);
    await expect(reader.read(REPO)).resolves.toMatchObject({
      ok: true,
      primitives: [{ name: "tdd" }],
      github: { kind: "unknown" },
    });
  });
});

describe("DeployStateReader on the Harness's GitHub pages", () => {
  const files = [".claude/skills/tdd/SKILL.md"];
  const HARNESS = "https://github.com/acme/harness";
  const repoAt = (ref: string) =>
    new InMemoryFileSystem({
      files: {
        [LOCKFILE]: lockfile(rootPackageEntry(ref, files, ["tdd"])),
        ...onDisk(REPO, files),
      },
    });
  const read = (
    fs: InMemoryFileSystem,
    harnessPage: DeployStateExtras["harnessPage"],
  ) => new DeployStateReader({ platform: "linux", fs, harnessPage }).read(REPO);

  it("links each selected skill to its folder, and the release to its page", async () => {
    const result = await read(repoAt("v0.3.2"), async () => ({
      kind: "link",
      url: HARNESS,
    }));
    expect(result).toMatchObject({
      primitives: [
        {
          name: "tdd",
          github: {
            kind: "link",
            url: `${HARNESS}/tree/v0.3.2/.apm/skills/tdd`,
          },
        },
      ],
      releaseGitHub: { kind: "link", url: `${HARNESS}/releases/tag/v0.3.2` },
    });
  });

  it("links the latest release to its page beside the current one", async () => {
    const result = await new DeployStateReader({
      platform: "linux",
      fs: repoAt("v0.3.2"),
      harnessPage: async () => ({ kind: "link", url: HARNESS }),
      releaseHead: latestIs("v0.3.4"),
    }).read(REPO);
    expect(result).toMatchObject({
      latestReleaseGitHub: {
        kind: "link",
        url: `${HARNESS}/releases/tag/v0.3.4`,
      },
    });
  });

  it("links nothing on a root package from another repository", async () => {
    const result = await read(repoAt("v0.3.2"), async () => ({
      kind: "link",
      url: "https://github.com/someone/else",
    }));
    expect(result).not.toHaveProperty("releaseGitHub");
    expect(result).not.toHaveProperty("primitives.0.github");
  });

  it("links nothing at a ref that is not a release tag", async () => {
    const result = await read(repoAt("main"), async () => ({
      kind: "link",
      url: HARNESS,
    }));
    expect(result).not.toHaveProperty("releaseGitHub");
    expect(result).not.toHaveProperty("primitives.0.github");
  });

  it("links nothing where the Harness has no GitHub page", async () => {
    const result = await read(repoAt("v0.3.2"), async () => null);
    expect(result).not.toHaveProperty("releaseGitHub");
    expect(result).not.toHaveProperty("primitives.0.github");
  });

  it("reads a failed Harness origin read as unknown and still reads the rest", async () => {
    const result = await read(repoAt("v0.3.2"), async () => {
      throw new Error("git unavailable");
    });
    expect(result).toMatchObject({
      ok: true,
      primitives: [{ name: "tdd", github: { kind: "unknown" } }],
      releaseGitHub: { kind: "unknown" },
    });
  });

  it("links nothing at a non-release ref, even when the Harness origin read failed", async () => {
    const result = await read(repoAt("main"), async () => {
      throw new Error("git unavailable");
    });
    expect(result).not.toHaveProperty("releaseGitHub");
    expect(result).not.toHaveProperty("primitives.0.github");
  });

  const legacyAt = (ref: string, virtualPath = ".apm/skills/tdd") =>
    `- repo_url: acme/harness\n  host: github.com\n  resolved_commit: ec491f154c9d5c9a6c5db56d1946c4c34f3899bb\n  resolved_ref: ${ref}\n  virtual_path: ${virtualPath}\n  is_virtual: true\n  package_type: claude_skill\n  deployed_files:\n  - .claude/skills/tdd\n  content_hash: sha256:abc\n`;
  const legacyRepo = (ref: string, virtualPath?: string) =>
    new InMemoryFileSystem({
      files: { [LOCKFILE]: lockfile(legacyAt(ref, virtualPath)) },
    });

  it("links a per-skill dependency on the Harness to its folder at its own tag", async () => {
    const result = await read(legacyRepo("v0.2.0"), async () => ({
      kind: "link",
      url: HARNESS,
    }));
    expect(result).toMatchObject({
      primitives: [
        {
          name: "tdd",
          github: {
            kind: "link",
            url: `${HARNESS}/tree/v0.2.0/.apm/skills/tdd`,
          },
        },
      ],
    });
  });

  it("reads the Harness page once for every entry that links, and never where none could", async () => {
    let reads = 0;
    const counted = async () => {
      reads += 1;
      return { kind: "link", url: HARNESS } as const;
    };
    const twoSkills = new InMemoryFileSystem({
      files: {
        [LOCKFILE]: lockfile(
          legacyAt("v0.2.0") + legacyAt("v0.2.1", ".apm/skills/grill"),
        ),
      },
    });
    const noEntries = new InMemoryFileSystem({
      files: {
        [LOCKFILE]:
          "lockfile_version: '1'\napm_version: 0.16.0\ndependencies: []\n",
      },
    });

    await read(twoSkills, counted);
    expect(reads).toBe(1);
    await read(noEntries, counted);
    expect(reads).toBe(1);
  });

  it("links no per-skill dependency off the Harness layout or a release tag", async () => {
    const page = async () => ({ kind: "link", url: HARNESS }) as const;
    for (const fs of [legacyRepo("main"), legacyRepo("v0.2.0", "skills/tdd")]) {
      const result = await read(fs, page);
      expect(result).toMatchObject({ primitives: [{ name: "tdd" }] });
      expect(result).not.toHaveProperty("primitives.0.github");
    }
  });

  it("reads a per-skill dependency as unknown when the Harness origin read failed", async () => {
    const result = await read(legacyRepo("v0.2.0"), async () => {
      throw new Error("git unavailable");
    });
    expect(result).toMatchObject({
      primitives: [{ name: "tdd", github: { kind: "unknown" } }],
    });
  });

  it("links a Global per-skill dependency the same way", async () => {
    const reader = new GlobalDeployStateReader({
      platform: "linux",
      fs: new InMemoryFileSystem({
        files: { [GLOBAL_LOCKFILE]: lockfile(legacyAt("v0.2.0")) },
      }),
      globalLayout: () => DEFAULT_GLOBAL_LAYOUT,
      toolPresence: fakePresence(["claude"]),
      treeRoot: () => "/home",
      harnessPage: async () => ({ kind: "link", url: HARNESS }),
    });
    await expect(reader.readGlobal(GLOBAL_ROOT)).resolves.toMatchObject({
      primitives: [
        {
          name: "tdd",
          github: {
            kind: "link",
            url: `${HARNESS}/tree/v0.2.0/.apm/skills/tdd`,
          },
        },
      ],
    });
  });

  it("links Global's skills and release the same way", async () => {
    const fs = new InMemoryFileSystem({
      files: {
        [GLOBAL_LOCKFILE]: lockfile(rootPackageEntry("v0.3.2", files, ["tdd"])),
        ...onDisk("/home", files),
      },
    });
    const reader = new GlobalDeployStateReader({
      platform: "linux",
      fs,
      globalLayout: () => DEFAULT_GLOBAL_LAYOUT,
      toolPresence: fakePresence(["claude"]),
      treeRoot: () => "/home",
      harnessPage: async () => ({ kind: "link", url: HARNESS }),
    });
    await expect(reader.readGlobal(GLOBAL_ROOT)).resolves.toMatchObject({
      primitives: [
        {
          name: "tdd",
          github: {
            kind: "link",
            url: `${HARNESS}/tree/v0.3.2/.apm/skills/tdd`,
          },
        },
      ],
      releaseGitHub: {
        kind: "link",
        url: `${HARNESS}/releases/tag/v0.3.2`,
      },
    });
  });
});
