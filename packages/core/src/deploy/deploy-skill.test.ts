import { describe, expect, it } from "vitest";
import {
  type BulkDeployReport,
  type DeployedContentPort,
  type DeployedContentState,
  DeploySkill,
  type DeployTarget,
  type RecordedPackageResult,
  type ResolveLatestTagResult,
} from "./deploy-skill";
import type { SupportedTool } from "./deploy-tools";
import { deployedCopies } from "./deployed-content.fake";
import { DEFAULT_GLOBAL_LAYOUT } from "./global-layout.fake";
import { InFlightLocks } from "./in-flight-locks";
import { LocalCopyGuard } from "./local-copy-guard";
import { selectionWorld } from "./selection-writer-fake";
import type { WriteReport } from "./write-report";

const repo = (repoPath: string): DeployTarget => ({ kind: "repo", repoPath });
const globalTarget: DeployTarget = { kind: "global" };

const copyAt = (
  state: DeployedContentState,
  target: DeployTarget = repo("/registered/repo"),
  name = "tdd",
): DeployedContentPort => deployedCopies([{ target, name, state }]).content;

const editedCopies = (
  states: Record<string, DeployedContentState>,
): DeployedContentPort =>
  deployedCopies(
    Object.entries(states).map(([name, state]) => ({
      target: repo("/registered/repo"),
      name,
      state,
    })),
  ).content;

const withLinks = (
  linkedDestination: DeployedContentPort["linkedDestination"],
): DeployedContentPort => {
  const none = deployedCopies([]).content;
  return {
    readLockfile: (target) => none.readLockfile(target),
    classify: (input) => none.classify(input),
    contentDigest: (input) => none.contentDigest(input),
    linkedDestination,
    handMadeFolders: (input) => none.handMadeFolders(input),
  };
};

const buildDeps = (
  overrides?: Partial<
    Omit<ConstructorParameters<typeof DeploySkill>[0], "deployedContent">
  > & { deployedContent?: DeployedContentPort },
) => {
  const world = selectionWorld();
  const deployed = world.calls;
  const classified: Array<{
    target: DeployTarget;
    name: string;
    tools?: readonly SupportedTool[];
  }> = [];
  const noCopies = deployedCopies([]).content;
  const base = {
    platform: "linux" as const,
    inventory: {
      read: async () => ({
        ok: true as const,
        primitives: [
          {
            type: "skill" as const,
            name: "tdd",
            description: "Test-driven development",
            path: ".apm/skills/tdd",
            pendingRelease: null,
          },
        ],
        unreadTypes: [],
      }),
    },
    registry: {
      isRegistered: async (path: string) => path === "/registered/repo",
    },
    apm: {
      resolveLatestTag: async (_ownerRepo: string) => ({
        ok: true as const,
        tag: "v0.5.1",
      }),
      deploySkill: async () => ({ ok: true as const }),
    },
    harnessOrigin: async () => ({
      host: "github.com",
      ownerRepo: "acme/harness",
    }),
    syncHarness: async () => {},
    inventoryGit: {
      skillExistsAtTag: async (_tag: string, _name: string) => true,
      skillDivergesFromTag: async (_tag: string, _name: string) => false,
      readSkillFilesAtTag: async (_tag: string, _name: string) => null,
    },
    deployedContent: {
      readLockfile: (target: DeployTarget) => noCopies.readLockfile(target),
      classify: async (
        input: Parameters<DeployedContentPort["classify"]>[0],
      ) => {
        const { lockfile: _shared, ...asked } = input;
        classified.push(asked);
        return noCopies.classify(input);
      },
      contentDigest: async (input: {
        target: DeployTarget;
        name: string;
        tools?: readonly SupportedTool[];
      }) => noCopies.contentDigest(input),
      linkedDestination: async () => null,
      handMadeFolders: async () => [],
    },
    globalLayout: () => DEFAULT_GLOBAL_LAYOUT,
    toolPresence: {
      detectGlobalTools: async (): Promise<SupportedTool[]> => [
        "claude",
        "codex",
      ],
    },
    recordedPackage: {
      read: async () =>
        ({
          kind: "recorded",
          reading: { kind: "skill", name: "tdd" },
        }) as RecordedPackageResult,
    },
    canonicalPath: async (path: string) => path,
    locks: new InFlightLocks(),
    selection: world.writer,
    outcomes: {
      read: async ({ release }: { release: string | null }) => ({
        release,
        places: [],
      }),
    },
    ...overrides,
  };
  const copyGuard = new LocalCopyGuard({ content: base.deployedContent });
  const deps = { ...base, copyGuard };
  return { deps, deployed, classified, copyGuard, world };
};

describe("DeploySkill", () => {
  it("refuses to call an install that placed nothing a clean deploy, whatever apm reported", async () => {
    const { deps, world } = buildDeps();
    world.landsOnly([]);

    const result = await new DeploySkill(deps).execute({
      type: "skill",
      name: "tdd",
      target: repo("/registered/repo"),
    });

    expect(result).toEqual({ ok: false, error: "deploy-incomplete" });
  });

  it("completes a global deploy while an undetected tool's folder keeps its copies", async () => {
    const { deps, world } = buildDeps({
      globalLayout: () => DEFAULT_GLOBAL_LAYOUT,
      toolPresence: { detectGlobalTools: async () => ["claude"] },
    });
    world.seed({ release: "v0.5.1", skills: ["review"] });

    const result = await new DeploySkill(deps).execute({
      type: "skill",
      name: "tdd",
      target: globalTarget,
    });

    expect(result.ok).toBe(true);
    expect(world.files.has("/target/.agents/skills/review/SKILL.md")).toBe(
      true,
    );
  });

  const echoedOutcomes = {
    read: async ({
      release,
      names,
    }: {
      release: string | null;
      names: readonly string[];
    }) => ({
      release,
      places: [
        {
          path: "~/.claude/skills",
          tool: "claude" as const,
          detected: true,
          skills: names.map((name) => ({
            name,
            reading: "at-release" as const,
          })),
        },
      ],
    }),
  };
  const outcomeNames = (report: WriteReport | undefined) =>
    report?.places.flatMap((place) => place.skills.map((skill) => skill.name));

  it("reads every Global folder back over the whole Selection the install wrote", async () => {
    const { deps, world } = buildDeps({ outcomes: echoedOutcomes });
    world.seed({ release: "v0.5.1", skills: ["review"] });

    const report = await new DeploySkill(deps).executeBatch({
      names: ["tdd"],
      target: globalTarget,
    });

    expect(outcomeNames(report.report)).toEqual(["review", "tdd"]);
  });

  it("states the Global folders after a single deploy too", async () => {
    const { deps } = buildDeps({ outcomes: echoedOutcomes });

    const result = await new DeploySkill(deps).execute({
      type: "skill",
      name: "tdd",
      target: globalTarget,
    });

    expect(result.ok ? outcomeNames(result.report) : null).toEqual(["tdd"]);
  });

  it("states the repository's places after a single deploy to it", async () => {
    const { deps } = buildDeps({ outcomes: echoedOutcomes });

    const result = await new DeploySkill(deps).execute({
      type: "skill",
      name: "tdd",
      target: repo("/registered/repo"),
    });

    expect(result.ok ? outcomeNames(result.report) : null).toEqual(["tdd"]);
  });

  it("refuses a global install that landed only part of the selection", async () => {
    const { deps, world } = buildDeps();
    world.seed({ release: "v0.5.1", skills: ["review"] });
    world.landsOnly(["review"]);

    const result = await new DeploySkill(deps).execute({
      type: "skill",
      name: "tdd",
      target: globalTarget,
    });

    expect(result).toEqual({ ok: false, error: "deploy-incomplete" });
  });

  it("keeps the unfinished operation so a retry can converge on it", async () => {
    const { deps, world } = buildDeps();
    world.landsOnly([]);

    await new DeploySkill(deps).execute({
      type: "skill",
      name: "tdd",
      target: repo("/registered/repo"),
    });

    expect(await world.operations.read("/registered/repo")).toMatchObject({
      kind: "deploy",
      release: "v0.5.1",
      desired: ["tdd"],
    });
  });

  it("refuses a second operation while one is unfinished", async () => {
    const { deps, world } = buildDeps();
    world.landsOnly([]);
    const deploy = new DeploySkill(deps);
    const request = {
      type: "skill",
      name: "tdd",
      target: repo("/registered/repo"),
    };

    await deploy.execute(request);
    world.landsOnly(null);

    expect(await deploy.execute(request)).toEqual({
      ok: false,
      error: "operation-unfinished",
    });
  });

  it("deploys a corrected release over a copy apm itself left unverifiable", async () => {
    const { deps } = buildDeps({
      deployedContent: copyAt("unverifiable"),
      recordedPackage: {
        read: async () => ({
          kind: "recorded" as const,
          reading: { kind: "unsupported" as const, packageType: "hybrid" },
        }),
      },
    });

    expect(
      await new DeploySkill(deps).execute({
        type: "skill",
        name: "tdd",
        target: repo("/registered/repo"),
      }),
    ).toEqual({
      ok: true,
      deployed: { type: "skill", name: "tdd", version: "v0.5.1" },
      report: { release: "v0.5.1", places: [] },
    });
  });

  it("installs nothing when the target's deployment record cannot be read", async () => {
    const { deps, deployed, world } = buildDeps();
    world.files.set("/target/apm.lock.yaml", "dependencies: [\n");

    const result = await new DeploySkill(deps).execute({
      type: "skill",
      name: "tdd",
      target: repo("/registered/repo"),
    });

    expect(result).toEqual({ ok: false, error: "lockfile-malformed" });
    expect(deployed).toEqual([]);
  });

  it("deploys a known skill to a registered repo at the latest tag", async () => {
    const { deps, deployed } = buildDeps();
    const result = await new DeploySkill(deps).execute({
      type: "skill",
      name: "tdd",
      target: repo("/registered/repo"),
    });

    expect(result).toEqual({
      ok: true,
      deployed: { type: "skill", name: "tdd", version: "v0.5.1" },
      report: { release: "v0.5.1", places: [] },
    });
    expect(deployed).toEqual([
      {
        command: "install",
        target: repo("/registered/repo"),
        ref: "github.com/acme/harness#v0.5.1",
        skills: ["tdd"],
      },
    ]);
  });

  it("adds a skill to the selection at the release the target already follows", async () => {
    const { deps, deployed, world } = buildDeps();
    world.seed({ release: "v0.4.0", skills: ["review"] });

    const result = await new DeploySkill(deps).execute({
      type: "skill",
      name: "tdd",
      target: repo("/registered/repo"),
    });

    expect(result).toEqual({
      ok: true,
      deployed: { type: "skill", name: "tdd", version: "v0.4.0" },
      report: { release: "v0.4.0", places: [] },
    });
    expect(deployed).toEqual([
      {
        command: "install",
        target: repo("/registered/repo"),
        ref: "github.com/acme/harness#v0.4.0",
        skills: ["review", "tdd"],
      },
    ]);
  });

  it("refuses a deploy on a target still pinned per skill", async () => {
    const { deps, deployed, world } = buildDeps();
    world.files.set(
      "/target/apm.lock.yaml",
      `dependencies:
- repo_url: acme/harness
  host: github.com
  resolved_ref: v0.4.0
  virtual_path: .apm/skills/review
  package_type: claude_skill
`,
    );

    expect(
      await new DeploySkill(deps).execute({
        type: "skill",
        name: "tdd",
        target: repo("/registered/repo"),
      }),
    ).toEqual({ ok: false, error: "target-pinned-per-skill" });
    expect(deployed).toEqual([]);
  });

  it("refuses before any write when the manifest names a shape it will not edit", async () => {
    const { deps, deployed, world } = buildDeps();
    world.seed({ release: "v0.4.0", skills: ["review"] });
    world.files.set(
      "/target/apm.yml",
      "dependencies:\n  apm:\n    - github.com/acme/harness#v0.4.0\n",
    );

    expect(
      await new DeploySkill(deps).execute({
        type: "skill",
        name: "tdd",
        target: repo("/registered/repo"),
      }),
    ).toEqual({ ok: false, error: "manifest-not-recognised" });
    expect(deployed).toEqual([]);
  });

  it("refuses before any write when the manifest holds a legacy per-skill entry beside the root package", async () => {
    const { deps, deployed, world } = buildDeps();
    world.seed({ release: "v0.4.0", skills: ["review"] });
    const pair = world.addsLegacyEntry();

    expect(
      await new DeploySkill(deps).execute({
        type: "skill",
        name: "tdd",
        target: repo("/registered/repo"),
      }),
    ).toEqual({ ok: false, error: "manifest-legacy-entry" });
    expect(deployed).toEqual([]);
    expect(world.files.get("/target/apm.yml")).toBe(pair);
    expect(await world.operations.read("/registered/repo")).toBeNull();
  });

  it("refuses when the skill is not in the release the target follows", async () => {
    const { deps, deployed, world } = buildDeps({
      inventoryGit: {
        skillExistsAtTag: async (tag: string) => tag !== "v0.4.0",
        skillDivergesFromTag: async () => false,
        readSkillFilesAtTag: async () => null,
      },
    });
    world.seed({ release: "v0.4.0", skills: ["review"] });

    expect(
      await new DeploySkill(deps).execute({
        type: "skill",
        name: "tdd",
        target: repo("/registered/repo"),
      }),
    ).toEqual({ ok: false, error: "not-at-target-release" });
    expect(deployed).toEqual([]);
  });

  describe("a Harness copy that differs from the release a Behind target follows", () => {
    const behind = (
      divergesAt: (tag: string) => boolean,
      latest: ResolveLatestTagResult = { ok: true, tag: "v2.0.0" },
    ) => {
      const built = buildDeps({
        apm: {
          resolveLatestTag: async () => latest,
          deploySkill: async () => ({ ok: true as const }),
        },
        inventoryGit: {
          skillExistsAtTag: async () => true,
          skillDivergesFromTag: async (tag: string) => divergesAt(tag),
          readSkillFilesAtTag: async () => null,
        },
      });
      built.world.seed({ release: "v1.1.0", skills: ["review"] });
      return built;
    };
    const deployTdd = (deps: ReturnType<typeof behind>["deps"]) =>
      new DeploySkill(deps).execute({
        type: "skill",
        name: "tdd",
        target: repo("/registered/repo"),
      });

    it("refuses as Behind when the copy equals the latest release", async () => {
      const { deps, deployed } = behind((tag) => tag === "v1.1.0");

      expect(await deployTdd(deps)).toEqual({
        ok: false,
        error: "target-behind-release",
      });
      expect(deployed).toEqual([]);
    });

    it("refuses as unreleased when the copy differs from the latest release too", async () => {
      const { deps, deployed } = behind(() => true);

      expect(await deployTdd(deps)).toEqual({
        ok: false,
        error: "local-diverged-from-tag",
      });
      expect(deployed).toEqual([]);
    });

    it("refuses as unreleased when the latest release cannot be read", async () => {
      const { deps, deployed } = behind((tag) => tag === "v1.1.0", {
        ok: false,
        reason: "timed-out",
      });

      expect(await deployTdd(deps)).toEqual({
        ok: false,
        error: "local-diverged-from-tag",
      });
      expect(deployed).toEqual([]);
    });

    it("refuses as unreleased when reading the latest release throws", async () => {
      const { deps, deployed, world } = buildDeps({
        apm: {
          resolveLatestTag: async () => {
            throw new Error("apm crashed");
          },
          deploySkill: async () => ({ ok: true as const }),
        },
        inventoryGit: {
          skillExistsAtTag: async () => true,
          skillDivergesFromTag: async (tag: string) => tag === "v1.1.0",
          readSkillFilesAtTag: async () => null,
        },
      });
      world.seed({ release: "v1.1.0", skills: ["review"] });

      expect(await deployTdd(deps)).toEqual({
        ok: false,
        error: "local-diverged-from-tag",
      });
      expect(deployed).toEqual([]);
    });
  });

  it("deploys a known skill globally at the latest tag", async () => {
    const { deps, deployed } = buildDeps();
    const result = await new DeploySkill(deps).execute({
      type: "skill",
      name: "tdd",
      target: globalTarget,
    });

    expect(result).toEqual({
      ok: true,
      deployed: { type: "skill", name: "tdd", version: "v0.5.1" },
      report: { release: "v0.5.1", places: [] },
    });
    expect(deployed).toEqual([
      {
        command: "install",
        target: globalTarget,
        ref: "github.com/acme/harness#v0.5.1",
        skills: ["tdd"],
        tools: ["claude", "codex"],
      },
    ]);
  });

  it("targets only the detected tool on a single-tool machine", async () => {
    const { deps, deployed } = buildDeps({
      globalLayout: () => DEFAULT_GLOBAL_LAYOUT,
      toolPresence: { detectGlobalTools: async () => ["claude"] },
    });
    const result = await new DeploySkill(deps).execute({
      type: "skill",
      name: "tdd",
      target: globalTarget,
    });

    expect(result.ok).toBe(true);
    expect(deployed).toEqual([
      {
        command: "install",
        target: globalTarget,
        ref: "github.com/acme/harness#v0.5.1",
        skills: ["tdd"],
        tools: ["claude"],
      },
    ]);
  });

  it("scopes the destination guard to the detected tools on a global deploy", async () => {
    const { deps, classified } = buildDeps({
      globalLayout: () => DEFAULT_GLOBAL_LAYOUT,
      toolPresence: { detectGlobalTools: async () => ["claude"] },
    });
    await new DeploySkill(deps).execute({
      type: "skill",
      name: "tdd",
      target: globalTarget,
    });

    expect(classified).toEqual([
      {
        target: globalTarget,
        name: "tdd",
        tools: ["claude"],
        release: "v0.5.1",
      },
    ]);
  });

  it("passes no tool scope to the guard for a repo deploy", async () => {
    const { deps, classified } = buildDeps();
    await new DeploySkill(deps).execute({
      type: "skill",
      name: "tdd",
      target: repo("/registered/repo"),
    });

    expect(classified).toEqual([
      {
        target: repo("/registered/repo"),
        name: "tdd",
        tools: undefined,
        release: "v0.5.1",
      },
    ]);
  });

  it("refuses a global deploy when no supported tool is detected, before apm", async () => {
    const { deps, deployed } = buildDeps({
      globalLayout: () => DEFAULT_GLOBAL_LAYOUT,
      toolPresence: { detectGlobalTools: async () => [] },
      apm: {
        resolveLatestTag: async () => {
          throw new Error("apm must not run when no tool is detected");
        },
        deploySkill: async () => {
          throw new Error("apm must not run when no tool is detected");
        },
      },
    });
    const result = await new DeploySkill(deps).execute({
      type: "skill",
      name: "tdd",
      target: globalTarget,
    });

    expect(result).toEqual({ ok: false, error: "no-supported-tool" });
    expect(deployed).toEqual([]);
  });

  it("never consults tool presence for a repo deploy", async () => {
    const { deps, deployed } = buildDeps({
      globalLayout: () => DEFAULT_GLOBAL_LAYOUT,
      toolPresence: {
        detectGlobalTools: async () => {
          throw new Error("presence must not be probed for a repo deploy");
        },
      },
    });
    const result = await new DeploySkill(deps).execute({
      type: "skill",
      name: "tdd",
      target: repo("/registered/repo"),
    });

    expect(result.ok).toBe(true);
    expect(deployed).toEqual([
      {
        command: "install",
        target: repo("/registered/repo"),
        ref: "github.com/acme/harness#v0.5.1",
        skills: ["tdd"],
      },
    ]);
  });

  it("deploys globally without consulting the registry", async () => {
    const { deps, deployed } = buildDeps({
      registry: {
        isRegistered: async () => {
          throw new Error("registry must not be consulted for a global deploy");
        },
      },
    });
    const result = await new DeploySkill(deps).execute({
      type: "skill",
      name: "tdd",
      target: globalTarget,
    });

    expect(result).toEqual({
      ok: true,
      deployed: { type: "skill", name: "tdd", version: "v0.5.1" },
      report: { release: "v0.5.1", places: [] },
    });
    expect(deployed).toHaveLength(1);
  });

  it("rejects a non-skill primitive type, before touching any port", async () => {
    const { deps, deployed } = buildDeps();
    const result = await new DeploySkill(deps).execute({
      type: "hook",
      name: "tdd",
      target: repo("/registered/repo"),
    });

    expect(result).toEqual({ ok: false, error: "unsupported-primitive-type" });
    expect(deployed).toEqual([]);
  });

  it("rejects a name that is not a strict slug, before touching any port", async () => {
    const { deps, deployed } = buildDeps();
    const result = await new DeploySkill(deps).execute({
      type: "skill",
      name: "; rm -rf ~",
      target: repo("/registered/repo"),
    });

    expect(result).toEqual({ ok: false, error: "invalid-name" });
    expect(deployed).toEqual([]);
  });

  it("rejects a skill that is not in the inventory", async () => {
    const { deps, deployed } = buildDeps();
    const result = await new DeploySkill(deps).execute({
      type: "skill",
      name: "unknown-skill",
      target: repo("/registered/repo"),
    });

    expect(result).toEqual({ ok: false, error: "unknown-skill" });
    expect(deployed).toEqual([]);
  });

  it("rejects a skill name that only a released prompt holds", async () => {
    const { deps, deployed } = buildDeps({
      inventory: {
        read: async () => ({
          ok: true as const,
          primitives: [
            {
              type: "prompt" as const,
              name: "pr-review",
              description: "",
              path: ".maestro/prompts/pr-review.md",
              pendingRelease: null,
              text: "Review\n",
              example: "",
              nameValid: true,
            },
          ],
          unreadTypes: [],
        }),
      },
    });

    const result = await new DeploySkill(deps).execute({
      type: "skill",
      name: "pr-review",
      target: repo("/registered/repo"),
    });

    expect(result).toEqual({ ok: false, error: "unknown-skill" });
    expect(deployed).toEqual([]);
  });

  it("deploys one named skill out of an inventory that holds several", async () => {
    const { deps, deployed } = buildDeps({
      inventory: {
        read: async () => ({
          ok: true as const,
          primitives: [
            {
              type: "skill" as const,
              name: "jobs",
              description: "The board",
              path: ".apm/skills/jobs",
              pendingRelease: null,
            },
            {
              type: "skill" as const,
              name: "tdd",
              description: "Test-driven development",
              path: ".apm/skills/tdd",
              pendingRelease: null,
            },
          ],
          unreadTypes: [],
        }),
      },
    });

    const result = await new DeploySkill(deps).execute({
      type: "skill",
      name: "tdd",
      target: repo("/registered/repo"),
    });

    expect(result).toEqual({
      ok: true,
      deployed: { type: "skill", name: "tdd", version: "v0.5.1" },
      report: { release: "v0.5.1", places: [] },
    });
    expect(deployed).toHaveLength(1);
  });

  it("reports an unconfigured inventory instead of guessing", async () => {
    const { deps } = buildDeps({
      inventory: {
        read: async () => ({
          ok: false as const,
          error: "not-configured" as const,
        }),
      },
    });
    const result = await new DeploySkill(deps).execute({
      type: "skill",
      name: "tdd",
      target: repo("/registered/repo"),
    });

    expect(result).toEqual({ ok: false, error: "inventory-not-configured" });
  });

  it("reports an unreadable inventory apart from an unconfigured one", async () => {
    const { deps } = buildDeps({
      inventory: {
        read: async () => ({
          ok: false as const,
          error: "unreadable" as const,
        }),
      },
    });
    const result = await new DeploySkill(deps).execute({
      type: "skill",
      name: "tdd",
      target: repo("/registered/repo"),
    });

    expect(result).toEqual({ ok: false, error: "inventory-unreadable" });
  });

  it("rejects a repo that is not in the registry", async () => {
    const { deps, deployed } = buildDeps();
    const result = await new DeploySkill(deps).execute({
      type: "skill",
      name: "tdd",
      target: repo("/somewhere/else"),
    });

    expect(result).toEqual({ ok: false, error: "repo-not-registered" });
    expect(deployed).toEqual([]);
  });

  it("gates on registry membership before reading the inventory", async () => {
    const { deps } = buildDeps({
      inventory: {
        read: async () => {
          throw new Error(
            "inventory must not be read for an unregistered repo",
          );
        },
      },
    });
    const result = await new DeploySkill(deps).execute({
      type: "skill",
      name: "tdd",
      target: repo("/somewhere/else"),
    });

    expect(result).toEqual({ ok: false, error: "repo-not-registered" });
  });

  it("reports an unavailable or unparseable inventory origin", async () => {
    const { deps } = buildDeps({ harnessOrigin: async () => null });
    const result = await new DeploySkill(deps).execute({
      type: "skill",
      name: "tdd",
      target: repo("/registered/repo"),
    });

    expect(result).toEqual({
      ok: false,
      error: "inventory-origin-unavailable",
    });
  });

  it("reports no-published-tag when the inventory has no tag at all", async () => {
    const { deps, deployed } = buildDeps({
      apm: {
        resolveLatestTag: async () => ({ ok: false, reason: "no-tag" }),
        deploySkill: async () => {
          throw new Error("must not deploy without a tag");
        },
      },
    });
    const result = await new DeploySkill(deps).execute({
      type: "skill",
      name: "tdd",
      target: repo("/registered/repo"),
    });

    expect(result).toEqual({ ok: false, error: "no-published-tag" });
    expect(deployed).toEqual([]);
  });

  it("reports auth-required when apm cannot authenticate to GitHub", async () => {
    const { deps, deployed } = buildDeps({
      apm: {
        resolveLatestTag: async () => ({ ok: false, reason: "auth-required" }),
        deploySkill: async () => {
          throw new Error("must not deploy without an authenticated resolve");
        },
      },
    });
    const result = await new DeploySkill(deps).execute({
      type: "skill",
      name: "tdd",
      target: repo("/registered/repo"),
    });

    expect(result).toEqual({ ok: false, error: "auth-required" });
    expect(deployed).toEqual([]);
  });

  it("reports destination-symlinked, with no path when no destination is a link", async () => {
    const { deps, world } = buildDeps();
    world.refuseWith({ ok: false, reason: "destination-symlinked" });
    const result = await new DeploySkill(deps).execute({
      type: "skill",
      name: "tdd",
      target: repo("/registered/repo"),
    });

    expect(result).toEqual({ ok: false, error: "destination-symlinked" });
  });

  it("names the link apm refused, so the notice can name it", async () => {
    const { deps, world } = buildDeps({
      deployedContent: withLinks(async () => ({
        kind: "skill-folder",
        path: "/registered/repo/.claude/skills/tdd",
      })),
    });
    world.refuseWith({ ok: false, reason: "destination-symlinked" });
    const result = await new DeploySkill(deps).execute({
      type: "skill",
      name: "tdd",
      target: repo("/registered/repo"),
    });

    expect(result).toEqual({
      ok: false,
      error: "destination-symlinked",
      linked: {
        kind: "skill-folder",
        path: "/registered/repo/.claude/skills/tdd",
      },
    });
  });

  it("reports deploy-failed for an unclassified install failure", async () => {
    const { deps, world } = buildDeps();
    world.refuseWith({ ok: false, reason: "failed" });
    const result = await new DeploySkill(deps).execute({
      type: "skill",
      name: "tdd",
      target: repo("/registered/repo"),
    });

    expect(result).toEqual({ ok: false, error: "deploy-failed" });
  });

  it("reports deploy-timed-out for a timed-out install", async () => {
    const { deps, world } = buildDeps();
    world.refuseWith({ ok: false, reason: "timed-out" });
    const result = await new DeploySkill(deps).execute({
      type: "skill",
      name: "tdd",
      target: repo("/registered/repo"),
    });

    expect(result).toEqual({ ok: false, error: "deploy-timed-out" });
  });

  it("reports tag-check-timed-out and deploys nothing when the release lookup times out", async () => {
    const { deps, deployed } = buildDeps({
      apm: {
        resolveLatestTag: async () => ({ ok: false, reason: "timed-out" }),
        deploySkill: async () => {
          throw new Error("must not deploy after a timed-out resolve");
        },
      },
    });
    const result = await new DeploySkill(deps).execute({
      type: "skill",
      name: "tdd",
      target: repo("/registered/repo"),
    });

    expect(result).toEqual({ ok: false, error: "tag-check-timed-out" });
    expect(deployed).toEqual([]);
  });

  it("reports a generic resolve failure as a deploy that did not start", async () => {
    const { deps, deployed } = buildDeps({
      apm: {
        resolveLatestTag: async () => ({ ok: false, reason: "failed" }),
        deploySkill: async () => {
          throw new Error("must not deploy after a failed resolve");
        },
      },
    });
    const result = await new DeploySkill(deps).execute({
      type: "skill",
      name: "tdd",
      target: repo("/registered/repo"),
    });

    expect(result).toEqual({ ok: false, error: "deploy-not-started" });
    expect(deployed).toEqual([]);
  });

  it("reports no-published-tag when the latest tag does not contain the skill", async () => {
    const { deps, deployed } = buildDeps({
      inventoryGit: {
        skillExistsAtTag: async () => false,
        skillDivergesFromTag: async () => false,
        readSkillFilesAtTag: async () => null,
      },
    });
    const result = await new DeploySkill(deps).execute({
      type: "skill",
      name: "tdd",
      target: repo("/registered/repo"),
    });

    expect(result).toEqual({ ok: false, error: "no-published-tag" });
    expect(deployed).toEqual([]);
  });

  it("refuses to deploy a skill whose local tree diverges from the tag", async () => {
    const { deps, deployed } = buildDeps({
      inventoryGit: {
        skillExistsAtTag: async () => true,
        skillDivergesFromTag: async () => true,
        readSkillFilesAtTag: async () => null,
      },
    });
    const result = await new DeploySkill(deps).execute({
      type: "skill",
      name: "tdd",
      target: repo("/registered/repo"),
    });

    expect(result).toEqual({
      ok: false,
      error: "local-diverged-from-tag",
    });
    expect(deployed).toEqual([]);
  });

  it("refuses a global deploy when the local tree diverges from the tag", async () => {
    const { deps, deployed } = buildDeps({
      inventoryGit: {
        skillExistsAtTag: async () => true,
        skillDivergesFromTag: async () => true,
        readSkillFilesAtTag: async () => null,
      },
    });
    const result = await new DeploySkill(deps).execute({
      type: "skill",
      name: "tdd",
      target: globalTarget,
    });

    expect(result).toEqual({ ok: false, error: "local-diverged-from-tag" });
    expect(deployed).toEqual([]);
  });

  it("refuses to deploy when the deployed copy diverges from the lockfile", async () => {
    const { deps, deployed } = buildDeps({
      deployedContent: copyAt("diverged"),
    });
    const result = await new DeploySkill(deps).execute({
      type: "skill",
      name: "tdd",
      target: repo("/registered/repo"),
    });

    expect(result).toMatchObject({
      ok: false,
      error: "deployed-diverged-from-lock",
    });
    expect(deployed).toEqual([]);
  });

  it("refuses when the deployed copy cannot be verified (legacy lockfile)", async () => {
    const { deps, deployed } = buildDeps({
      deployedContent: copyAt("unverifiable"),
    });
    const result = await new DeploySkill(deps).execute({
      type: "skill",
      name: "tdd",
      target: repo("/registered/repo"),
    });

    expect(result).toMatchObject({
      ok: false,
      error: "deployed-unverifiable",
    });
    expect(deployed).toEqual([]);
  });

  it("refuses when the deployed copy cannot be read", async () => {
    const { deps, deployed } = buildDeps({
      deployedContent: copyAt("unreadable"),
    });
    const result = await new DeploySkill(deps).execute({
      type: "skill",
      name: "tdd",
      target: repo("/registered/repo"),
    });

    expect(result).toEqual({ ok: false, error: "deployed-unreadable" });
    expect(deployed).toEqual([]);
  });

  it("refuses when the target lockfile cannot be parsed", async () => {
    const { deps, deployed } = buildDeps({
      deployedContent: copyAt("lockfile-malformed"),
    });
    const result = await new DeploySkill(deps).execute({
      type: "skill",
      name: "tdd",
      target: repo("/registered/repo"),
    });

    expect(result).toEqual({ ok: false, error: "lockfile-malformed" });
    expect(deployed).toEqual([]);
  });

  it("offers no consent past a malformed lockfile", async () => {
    const { deps, deployed } = buildDeps({
      deployedContent: copyAt("lockfile-malformed"),
    });
    const result = await new DeploySkill(deps).execute({
      type: "skill",
      name: "tdd",
      target: repo("/registered/repo"),
      confirmedCopyReceipt: "a".repeat(64),
    });

    expect(result).toEqual({ ok: false, error: "lockfile-malformed" });
    expect(deployed).toEqual([]);
  });

  it("deploys when the deployed copy is clean (an unedited re-deploy)", async () => {
    const { deps, deployed } = buildDeps({
      deployedContent: copyAt("clean"),
    });
    const result = await new DeploySkill(deps).execute({
      type: "skill",
      name: "tdd",
      target: repo("/registered/repo"),
    });

    expect(result.ok).toBe(true);
    expect(deployed).toHaveLength(1);
  });

  it("refuses a global deploy when the deployed copy diverges", async () => {
    const { deps, deployed } = buildDeps({
      deployedContent: copyAt("diverged", globalTarget),
    });
    const result = await new DeploySkill(deps).execute({
      type: "skill",
      name: "tdd",
      target: globalTarget,
    });

    expect(result).toMatchObject({
      ok: false,
      error: "deployed-diverged-from-lock",
    });
    expect(deployed).toEqual([]);
  });

  it("deploys past a locally edited copy once its own receipt comes back", async () => {
    const { deps, deployed } = buildDeps({
      deployedContent: copyAt("diverged"),
    });
    const refusal = await new DeploySkill(deps).execute({
      type: "skill",
      name: "tdd",
      target: repo("/registered/repo"),
    });
    if (refusal.ok) {
      throw new Error("expected the edited copy to be refused");
    }
    expect(refusal.error).toBe("deployed-diverged-from-lock");
    expect(refusal.copyReceipt).toMatch(/^[0-9a-f]{64}$/);

    const result = await new DeploySkill(deps).execute({
      type: "skill",
      name: "tdd",
      target: repo("/registered/repo"),
      confirmedCopyReceipt: refusal.copyReceipt,
    });

    expect(result).toEqual({
      ok: true,
      deployed: { type: "skill", name: "tdd", version: "v0.5.1" },
      report: { release: "v0.5.1", places: [] },
    });
    expect(deployed).toHaveLength(1);
  });

  it("deploys past an unverified copy once its own receipt comes back", async () => {
    const { deps, deployed } = buildDeps({
      deployedContent: copyAt("unverifiable"),
    });
    const refusal = await new DeploySkill(deps).execute({
      type: "skill",
      name: "tdd",
      target: repo("/registered/repo"),
    });
    if (refusal.ok) {
      throw new Error("expected the unverified copy to be refused");
    }
    expect(refusal.error).toBe("deployed-unverifiable");

    const result = await new DeploySkill(deps).execute({
      type: "skill",
      name: "tdd",
      target: repo("/registered/repo"),
      confirmedCopyReceipt: refusal.copyReceipt,
    });

    expect(result.ok).toBe(true);
    expect(deployed).toHaveLength(1);
  });

  it("refuses a receipt minted for another skill on the same target", async () => {
    const { deps, deployed } = buildDeps({
      deployedContent: editedCopies({ tdd: "diverged", grill: "diverged" }),
      inventory: {
        read: async () => ({
          ok: true as const,
          primitives: [
            {
              type: "skill" as const,
              name: "tdd",
              description: "One",
              path: ".apm/skills/tdd",
              pendingRelease: null,
            },
            {
              type: "skill" as const,
              name: "grill",
              description: "Two",
              path: ".apm/skills/grill",
              pendingRelease: null,
            },
          ],
          unreadTypes: [],
        }),
      },
    });
    const other = await new DeploySkill(deps).execute({
      type: "skill",
      name: "grill",
      target: repo("/registered/repo"),
    });
    if (other.ok) {
      throw new Error("expected the edited copy to be refused");
    }

    const result = await new DeploySkill(deps).execute({
      type: "skill",
      name: "tdd",
      target: repo("/registered/repo"),
      confirmedCopyReceipt: other.copyReceipt,
    });

    expect(result).toMatchObject({
      ok: false,
      error: "deployed-diverged-from-lock",
    });
    expect(deployed).toEqual([]);
  });

  it("consents to the copy only — source divergence still refuses", async () => {
    const { deps, deployed } = buildDeps({
      inventoryGit: {
        skillExistsAtTag: async () => true,
        skillDivergesFromTag: async () => true,
        readSkillFilesAtTag: async () => null,
      },
      deployedContent: copyAt("diverged"),
    });
    const result = await new DeploySkill(deps).execute({
      type: "skill",
      name: "tdd",
      target: repo("/registered/repo"),
      confirmedCopyReceipt: "a".repeat(64),
    });

    expect(result).toEqual({ ok: false, error: "local-diverged-from-tag" });
    expect(deployed).toEqual([]);
  });

  it("offers no consent past an unreadable deployed copy", async () => {
    const { deps, deployed } = buildDeps({
      deployedContent: copyAt("unreadable"),
    });
    const result = await new DeploySkill(deps).execute({
      type: "skill",
      name: "tdd",
      target: repo("/registered/repo"),
      confirmedCopyReceipt: "a".repeat(64),
    });

    expect(result).toEqual({ ok: false, error: "deployed-unreadable" });
    expect(deployed).toEqual([]);
  });

  it("rejects a concurrent deploy to the same repo while one is in progress", async () => {
    let release: () => void = () => undefined;
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    const { deps } = buildDeps({
      apm: {
        resolveLatestTag: async () => ({ ok: true, tag: "v0.5.1" }),
        deploySkill: async () => {
          await gate;
          return { ok: true as const };
        },
      },
      canonicalPath: async (_path: string) => "/canonical/repo",
    });
    const useCase = new DeploySkill(deps);

    const first = useCase.execute({
      type: "skill",
      name: "tdd",
      target: repo("/registered/repo"),
    });
    const second = await useCase.execute({
      type: "skill",
      name: "tdd",
      target: repo("/registered/repo"),
    });

    expect(second).toEqual({ ok: false, error: "deploy-in-progress" });

    release();
    await expect(first).resolves.toEqual({
      ok: true,
      deployed: { type: "skill", name: "tdd", version: "v0.5.1" },
      report: { release: "v0.5.1", places: [] },
    });
  });

  it("rejects a concurrent deploy through a symlinked spelling of the same repo", async () => {
    let release: () => void = () => undefined;
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    const { deps } = buildDeps({
      registry: { isRegistered: async () => true },
      apm: {
        resolveLatestTag: async () => ({ ok: true, tag: "v0.5.1" }),
        deploySkill: async () => {
          await gate;
          return { ok: true as const };
        },
      },
      canonicalPath: async (_path: string) => "/canonical/repo",
    });
    const useCase = new DeploySkill(deps);

    const first = useCase.execute({
      type: "skill",
      name: "tdd",
      target: repo("/registered/repo"),
    });
    const second = await useCase.execute({
      type: "skill",
      name: "tdd",
      target: repo("/link/to/registered/repo"),
    });

    expect(second).toEqual({ ok: false, error: "deploy-in-progress" });
    release();
    await first;
  });

  it("rejects a concurrent global deploy while one is in progress", async () => {
    let release: () => void = () => undefined;
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    const { deps } = buildDeps({
      apm: {
        resolveLatestTag: async () => ({ ok: true, tag: "v0.5.1" }),
        deploySkill: async () => {
          await gate;
          return { ok: true as const };
        },
      },
    });
    const useCase = new DeploySkill(deps);

    const first = useCase.execute({
      type: "skill",
      name: "tdd",
      target: globalTarget,
    });
    const second = await useCase.execute({
      type: "skill",
      name: "tdd",
      target: globalTarget,
    });

    expect(second).toEqual({ ok: false, error: "deploy-in-progress" });

    release();
    await expect(first).resolves.toEqual({
      ok: true,
      deployed: { type: "skill", name: "tdd", version: "v0.5.1" },
      report: { release: "v0.5.1", places: [] },
    });
  });

  it("releases the deploy lock after a finished deploy, even a failed one", async () => {
    const { deps, world } = buildDeps();
    world.refuseWith({ ok: false, reason: "failed" });
    const useCase = new DeploySkill(deps);
    const input = {
      type: "skill",
      name: "tdd",
      target: repo("/registered/repo"),
    };

    await expect(useCase.execute(input)).resolves.toEqual({
      ok: false,
      error: "deploy-failed",
    });
    await expect(useCase.execute(input)).resolves.toEqual({
      ok: false,
      error: "operation-unfinished",
    });
  });

  it("turns an apm install failure into a typed deploy-failed error", async () => {
    const { deps, world } = buildDeps();
    world.refuseWith("throw");
    const result = await new DeploySkill(deps).execute({
      type: "skill",
      name: "tdd",
      target: repo("/registered/repo"),
    });

    expect(result).toEqual({ ok: false, error: "deploy-failed" });
  });

  it("reports a thrown tag resolution as a deploy that did not start", async () => {
    const { deps, deployed } = buildDeps({
      apm: {
        resolveLatestTag: async () => {
          throw new Error("apm view failed: no network");
        },
        deploySkill: async () => ({ ok: true as const }),
      },
    });
    const result = await new DeploySkill(deps).execute({
      type: "skill",
      name: "tdd",
      target: repo("/registered/repo"),
    });

    expect(result).toEqual({ ok: false, error: "deploy-not-started" });
    expect(deployed).toEqual([]);
  });

  it("reports a failure while the install's operation is still pending as a deploy that did not finish", async () => {
    let installs: readonly unknown[] = [];
    const { deps, deployed, world } = buildDeps({
      deployedContent: withLinks(async () => {
        if (installs.length > 0) {
          throw new Error("lstat failed");
        }
        return null;
      }),
    });
    installs = deployed;
    world.refuseWith({ ok: false, reason: "destination-symlinked" });

    const result = await new DeploySkill(deps).execute({
      type: "skill",
      name: "tdd",
      target: repo("/registered/repo"),
    });

    expect(result).toEqual({ ok: false, error: "deploy-failed" });
    expect(await world.operations.read("/registered/repo")).not.toBeNull();
  });
});

describe("DeploySkill.executeBatch", () => {
  const skills = (...names: string[]) => ({
    read: async () => ({
      ok: true as const,
      primitives: names.map((name) => ({
        type: "skill" as const,
        name,
        description: name,
        path: `.apm/skills/${name}`,
        pendingRelease: null,
      })),
      unreadTypes: [],
    }),
  });

  it("deploys every staged name in one install and reports each success", async () => {
    const { deps, deployed } = buildDeps({
      inventory: skills("tdd", "review", "docs"),
    });

    const report = await new DeploySkill(deps).executeBatch({
      names: ["tdd", "review", "docs"],
      target: repo("/registered/repo"),
    });

    expect(report).toEqual({
      target: repo("/registered/repo"),
      deployed: [
        { name: "tdd", version: "v0.5.1" },
        { name: "review", version: "v0.5.1" },
        { name: "docs", version: "v0.5.1" },
      ],
      attention: [],
      failed: [],
      report: { release: "v0.5.1", places: [] },
    });
    expect(deployed).toEqual([
      {
        command: "install",
        target: repo("/registered/repo"),
        ref: "github.com/acme/harness#v0.5.1",
        skills: ["tdd", "review", "docs"],
      },
    ]);
  });

  it("leaves a name its own guard refuses out of the one install", async () => {
    const { deps, deployed } = buildDeps({
      inventory: skills("tdd", "review", "docs"),
      inventoryGit: {
        skillExistsAtTag: async () => true,
        skillDivergesFromTag: async (_tag, name) => name === "review",
        readSkillFilesAtTag: async () => null,
      },
    });

    const report = await new DeploySkill(deps).executeBatch({
      names: ["tdd", "review", "docs"],
      target: repo("/registered/repo"),
    });

    expect(report.deployed).toEqual([
      { name: "tdd", version: "v0.5.1" },
      { name: "docs", version: "v0.5.1" },
    ]);
    expect(report.failed).toEqual([
      { error: "local-diverged-from-tag", names: ["review"] },
    ]);
    expect(deployed.map((call) => call.skills)).toEqual([["tdd", "docs"]]);
  });

  it("holds back an edited copy as a forceable row with a receipt its own deploy accepts", async () => {
    const { deps, deployed } = buildDeps({
      inventory: skills("tdd", "review", "docs"),
      deployedContent: editedCopies({ review: "diverged", docs: "diverged" }),
    });
    const deploy = new DeploySkill(deps);

    const report = await deploy.executeBatch({
      names: ["tdd", "review", "docs"],
      target: repo("/registered/repo"),
    });

    expect(report.deployed).toEqual([{ name: "tdd", version: "v0.5.1" }]);
    expect(report.attention[0]).toEqual({
      name: "review",
      error: "deployed-diverged-from-lock",
      forceable: true,
      copyReceipt: expect.stringMatching(/^[0-9a-f]{64}$/),
      blockingCopies: [{ name: "review", verdict: "local-edits", folders: [] }],
    });
    expect(report.failed).toEqual([]);
    expect(deployed.map((call) => call.skills)).toEqual([["tdd"]]);

    const single = await deploy.execute({
      type: "skill",
      name: "review",
      target: repo("/registered/repo"),
      confirmedCopyReceipt: report.attention[0]?.copyReceipt,
    });

    expect(single).toEqual({
      ok: true,
      deployed: { type: "skill", name: "review", version: "v0.5.1" },
      report: { release: "v0.5.1", places: [] },
    });
  });

  it("reports a held name as not started when a failure follows a landed install", async () => {
    const edited = editedCopies({ review: "diverged" });
    let installs: readonly unknown[] = [];
    const { deps, deployed, world } = buildDeps({
      inventory: skills("tdd", "review"),
      deployedContent: {
        readLockfile: (target) =>
          installs.length > 0
            ? Promise.reject(new Error("disk gone"))
            : edited.readLockfile(target),
        classify: (input) => edited.classify(input),
        contentDigest: (input) => edited.contentDigest(input),
        linkedDestination: async () => null,
        handMadeFolders: async () => [],
      },
    });
    installs = deployed;

    const report = await new DeploySkill(deps).executeBatch({
      names: ["tdd", "review"],
      target: repo("/registered/repo"),
    });

    expect(report.deployed).toEqual([{ name: "tdd", version: "v0.5.1" }]);
    expect(report.failed).toEqual([
      { error: "deploy-not-started", names: ["review"] },
    ]);
    expect(await world.operations.read("/registered/repo")).toBeNull();
  });

  it("marks an unverifiable copy as forceable attention", async () => {
    const { deps } = buildDeps({
      inventory: skills("tdd"),
      deployedContent: editedCopies({ tdd: "unverifiable" }),
    });

    const report = await new DeploySkill(deps).executeBatch({
      names: ["tdd"],
      target: repo("/registered/repo"),
    });

    expect(report.attention).toEqual([
      expect.objectContaining({
        name: "tdd",
        error: "deployed-unverifiable",
        forceable: true,
      }),
    ]);
  });

  it("never honours a receipt smuggled into the batch input", async () => {
    const { deps, deployed } = buildDeps({
      deployedContent: editedCopies({ tdd: "diverged" }),
    });
    const deploy = new DeploySkill(deps);
    const refused = await deploy.execute({
      type: "skill",
      name: "tdd",
      target: repo("/registered/repo"),
    });
    if (refused.ok) {
      throw new Error("expected tdd to be refused");
    }

    const report = await deploy.executeBatch({
      names: ["tdd"],
      target: repo("/registered/repo"),
      confirmedCopyReceipt: refused.copyReceipt,
    } as Parameters<DeploySkill["executeBatch"]>[0]);

    expect(report.attention).toEqual([
      expect.objectContaining({
        name: "tdd",
        error: "deployed-diverged-from-lock",
      }),
    ]);
    expect(deployed).toEqual([]);
  });

  it("refuses over local edits in a skill that stays, before apm.yml or the record change", async () => {
    const { deps, deployed, world } = buildDeps({
      inventory: skills("tdd", "docs"),
      deployedContent: editedCopies({ docs: "diverged" }),
    });
    world.seed({ release: "v0.5.1", skills: ["docs"] });
    const manifest = world.files.get("/target/apm.yml");

    const report = await new DeploySkill(deps).executeBatch({
      names: ["tdd"],
      target: repo("/registered/repo"),
    });

    expect(report.attention.map((row) => [row.name, row.error])).toEqual([
      ["tdd", "deployed-diverged-from-lock"],
    ]);
    expect(deployed).toEqual([]);
    expect(world.files.get("/target/apm.yml")).toBe(manifest);
    expect(await world.operations.read("/registered/repo")).toBeNull();
  });

  it("installs nothing while a deployed copy outside the batch holds edits", async () => {
    const { deps, deployed, world } = buildDeps({
      inventory: skills("tdd", "review", "docs"),
      deployedContent: editedCopies({ docs: "diverged" }),
    });
    world.seed({ release: "v0.5.1", skills: ["docs"] });

    const report = await new DeploySkill(deps).executeBatch({
      names: ["tdd", "review"],
      target: repo("/registered/repo"),
    });

    expect(report.deployed).toEqual([]);
    expect(report.attention.map((row) => [row.name, row.error])).toEqual([
      ["tdd", "deployed-diverged-from-lock"],
      ["review", "deployed-diverged-from-lock"],
    ]);
    expect(deployed).toEqual([]);
  });

  it("names the deployed copy that holds a row, so its force names whose edits it replaces", async () => {
    const { deps, world } = buildDeps({
      inventory: skills("tdd", "docs"),
      deployedContent: editedCopies({ docs: "diverged" }),
    });
    world.seed({ release: "v0.5.1", skills: ["docs"] });

    const report = await new DeploySkill(deps).executeBatch({
      names: ["tdd"],
      target: repo("/registered/repo"),
    });

    expect(report.attention).toEqual([
      expect.objectContaining({
        name: "tdd",
        blockingCopies: [{ name: "docs", verdict: "local-edits", folders: [] }],
      }),
    ]);
  });

  it("names a row's own edited copy beside the deployed copies that hold it", async () => {
    const { deps, world } = buildDeps({
      inventory: skills("tdd", "review", "docs"),
      deployedContent: editedCopies({
        tdd: "diverged",
        review: "unverifiable",
        docs: "diverged",
      }),
    });
    world.seed({ release: "v0.5.1", skills: ["review", "docs"] });

    const report = await new DeploySkill(deps).executeBatch({
      names: ["tdd"],
      target: repo("/registered/repo"),
    });

    expect(report.attention).toEqual([
      expect.objectContaining({
        name: "tdd",
        blockingCopies: [
          { name: "review", verdict: "unverified", folders: [] },
          { name: "docs", verdict: "local-edits", folders: [] },
          { name: "tdd", verdict: "local-edits", folders: [] },
        ],
      }),
    ]);
  });

  it("names no copy apm itself left unverifiable among a row's holders", async () => {
    const { deps, world } = buildDeps({
      inventory: skills("tdd", "docs"),
      deployedContent: editedCopies({ tdd: "unverifiable", docs: "diverged" }),
      recordedPackage: {
        read: async ({ name }) =>
          name === "tdd"
            ? {
                kind: "recorded" as const,
                reading: {
                  kind: "unsupported" as const,
                  packageType: "hybrid",
                },
              }
            : { kind: "unverified" as const },
      },
    });
    world.seed({ release: "v0.5.1", skills: ["docs"] });

    const report = await new DeploySkill(deps).executeBatch({
      names: ["tdd"],
      target: repo("/registered/repo"),
    });

    expect(report.attention).toEqual([
      expect.objectContaining({
        name: "tdd",
        blockingCopies: [{ name: "docs", verdict: "local-edits", folders: [] }],
      }),
    ]);
  });

  it("installs nothing while a staged name's deployed copy holds edits", async () => {
    const { deps, deployed, world } = buildDeps({
      inventory: skills("tdd", "review"),
      deployedContent: editedCopies({ review: "diverged" }),
    });
    world.seed({ release: "v0.5.1", skills: ["review"] });

    const report = await new DeploySkill(deps).executeBatch({
      names: ["tdd", "review"],
      target: repo("/registered/repo"),
    });

    expect(report.deployed).toEqual([]);
    expect(report.attention.map((row) => [row.name, row.error])).toEqual([
      ["tdd", "deployed-diverged-from-lock"],
      ["review", "deployed-diverged-from-lock"],
    ]);
    expect(deployed).toEqual([]);
  });

  it("fails every name on one line when the one install fails", async () => {
    const { deps, world } = buildDeps({
      inventory: skills("tdd", "review"),
    });
    world.refuseWith("throw");

    const report = await new DeploySkill(deps).executeBatch({
      names: ["tdd", "review"],
      target: globalTarget,
    });

    expect(report.failed).toEqual([
      { error: "deploy-failed", names: ["tdd", "review"] },
    ]);
  });

  it("fails every name when a read throws, leaking nothing it said", async () => {
    const { deps } = buildDeps({
      inventory: {
        read: async () => {
          throw new Error("ENOENT: filesystem read failed");
        },
      },
    });

    const report = await new DeploySkill(deps).executeBatch({
      names: ["tdd", "review"],
      target: globalTarget,
    });

    expect(report).toEqual({
      target: globalTarget,
      deployed: [],
      attention: [],
      failed: [{ error: "deploy-not-started", names: ["tdd", "review"] }],
    });
  });

  it("counts an install that did not land as a failure, never as a success", async () => {
    const { deps, world } = buildDeps();
    world.landsOnly([]);

    const report = await new DeploySkill(deps).executeBatch({
      names: ["tdd"],
      target: repo("/registered/repo"),
    });

    expect(report.deployed).toEqual([]);
    expect(report.failed).toEqual([
      { error: "deploy-incomplete", names: ["tdd"] },
    ]);
  });

  it("merges identical failures into one line carrying every affected skill", async () => {
    const { deps, deployed } = buildDeps({
      inventory: skills("tdd", "review"),
      apm: {
        resolveLatestTag: async () => ({
          ok: false as const,
          reason: "auth-required" as const,
        }),
        deploySkill: async () => ({ ok: true as const }),
      },
    });

    const report = await new DeploySkill(deps).executeBatch({
      names: ["tdd", "review", "Not A Slug"],
      target: repo("/registered/repo"),
    });

    expect(report.failed).toEqual([
      { error: "auth-required", names: ["tdd", "review"] },
      { error: "invalid-name", names: ["Not A Slug"] },
    ]);
    expect(deployed).toEqual([]);
  });

  it("keeps each link apm would skip on its own failure line, before apm", async () => {
    const { deps, deployed } = buildDeps({
      inventory: skills("tdd", "review", "docs"),
      deployedContent: withLinks(async ({ name }) =>
        name === "tdd"
          ? null
          : {
              kind: "skill-folder",
              path: `/registered/repo/.claude/skills/${name}`,
            },
      ),
    });

    const report = await new DeploySkill(deps).executeBatch({
      names: ["tdd", "review", "docs"],
      target: repo("/registered/repo"),
    });

    expect(report.deployed).toEqual([{ name: "tdd", version: "v0.5.1" }]);
    expect(report.failed).toEqual([
      {
        error: "destination-symlinked",
        names: ["review"],
        linked: {
          kind: "skill-folder",
          path: "/registered/repo/.claude/skills/review",
        },
      },
      {
        error: "destination-symlinked",
        names: ["docs"],
        linked: {
          kind: "skill-folder",
          path: "/registered/repo/.claude/skills/docs",
        },
      },
    ]);
    expect(deployed.map((call) => call.skills)).toEqual([["tdd"]]);
  });

  it("leaves a linked skill out of the receipt a held row's own deploy accepts", async () => {
    const copies = editedCopies({ review: "diverged", docs: "diverged" });
    const { deps } = buildDeps({
      inventory: skills("review", "docs"),
      deployedContent: {
        readLockfile: (target) => copies.readLockfile(target),
        classify: (input) => copies.classify(input),
        contentDigest: (input) => copies.contentDigest(input),
        linkedDestination: async ({ name }) =>
          name === "docs"
            ? {
                kind: "skill-folder",
                path: "/registered/repo/.claude/skills/docs",
              }
            : null,
        handMadeFolders: (input) => copies.handMadeFolders(input),
      },
    });
    const deploy = new DeploySkill(deps);

    const report = await deploy.executeBatch({
      names: ["review", "docs"],
      target: repo("/registered/repo"),
    });
    const single = await deploy.execute({
      type: "skill",
      name: "review",
      target: repo("/registered/repo"),
      confirmedCopyReceipt: report.attention[0]?.copyReceipt,
    });

    expect(report.failed).toEqual([
      {
        error: "destination-symlinked",
        names: ["docs"],
        linked: {
          kind: "skill-folder",
          path: "/registered/repo/.claude/skills/docs",
        },
      },
    ]);
    expect(single).toEqual({
      ok: true,
      deployed: { type: "skill", name: "review", version: "v0.5.1" },
      report: { release: "v0.5.1", places: [] },
    });
  });

  it("carries the linked path and the Update target recovery a single deploy carries", async () => {
    const { deps, world } = buildDeps({
      inventory: skills("tdd", "review", "docs"),
      inventoryGit: {
        skillExistsAtTag: async (_tag, name) => name !== "tdd",
        skillDivergesFromTag: async () => false,
        readSkillFilesAtTag: async () => null,
      },
      deployedContent: withLinks(async ({ name }) =>
        name === "review"
          ? {
              kind: "skill-folder",
              path: "/registered/repo/.claude/skills/review",
            }
          : null,
      ),
    });
    world.seed({ release: "v0.4.0", skills: ["docs"] });

    const report = await new DeploySkill(deps).executeBatch({
      names: ["tdd", "review"],
      target: repo("/registered/repo"),
    });

    expect(report).toEqual({
      target: repo("/registered/repo"),
      deployed: [],
      attention: [
        { name: "tdd", error: "not-at-target-release", forceable: false },
      ],
      failed: [
        {
          error: "destination-symlinked",
          names: ["review"],
          linked: {
            kind: "skill-folder",
            path: "/registered/repo/.claude/skills/review",
          },
        },
      ],
      report: { release: "v0.4.0", places: [] },
    });
  });

  it("reports a target pinned per skill as attention, with no force to offer", async () => {
    const { deps, world } = buildDeps();
    world.files.set(
      "/target/apm.lock.yaml",
      `dependencies:
- repo_url: acme/harness
  host: github.com
  resolved_ref: v0.4.0
  virtual_path: .apm/skills/review
  package_type: claude_skill
`,
    );

    const report = await new DeploySkill(deps).executeBatch({
      names: ["tdd"],
      target: repo("/registered/repo"),
    });

    expect(report.attention).toEqual([
      { name: "tdd", error: "target-pinned-per-skill", forceable: false },
    ]);
    expect(report.failed).toEqual([]);
  });

  it("reports a busy target as attention, with no force to offer", async () => {
    const { deps } = buildDeps();
    let release: () => void = () => undefined;
    const held = deps.locks.run(
      "/registered/repo",
      () => new Promise<void>((resolve) => (release = resolve)),
    );

    const report = await new DeploySkill(deps).executeBatch({
      names: ["tdd"],
      target: repo("/registered/repo"),
    });
    release();
    await held;

    expect(report.attention).toEqual([
      { name: "tdd", error: "deploy-in-progress", forceable: false },
    ]);
    expect(report.failed).toEqual([]);
  });

  it("reports an unfinished operation as attention, with no force to offer", async () => {
    const { deps, world } = buildDeps();
    world.landsOnly([]);
    const deploy = new DeploySkill(deps);
    await deploy.executeBatch({
      names: ["tdd"],
      target: repo("/registered/repo"),
    });
    world.landsOnly(null);

    const report = await deploy.executeBatch({
      names: ["tdd"],
      target: repo("/registered/repo"),
    });

    expect(report.attention).toEqual([
      { name: "tdd", error: "operation-unfinished", forceable: false },
    ]);
    expect(report.failed).toEqual([]);
  });

  it("reports an unrecognised manifest as attention, with no force to offer", async () => {
    const { deps, world } = buildDeps();
    world.seed({ release: "v0.4.0", skills: ["review"] });
    world.files.set(
      "/target/apm.yml",
      "dependencies:\n  apm:\n    - github.com/acme/harness#v0.4.0\n",
    );

    const report = await new DeploySkill(deps).executeBatch({
      names: ["tdd"],
      target: repo("/registered/repo"),
    });

    expect(report.attention).toEqual([
      { name: "tdd", error: "manifest-not-recognised", forceable: false },
    ]);
    expect(report.failed).toEqual([]);
  });
});

describe("DeploySkill.deployAgain", () => {
  const skills = (...names: string[]) => ({
    read: async () => ({
      ok: true as const,
      primitives: names.map((name) => ({
        type: "skill" as const,
        name,
        description: name,
        path: `.apm/skills/${name}`,
        pendingRelease: null,
      })),
      unreadTypes: [],
    }),
  });

  const heldOnGlobal = () => {
    const fake = deployedCopies([
      {
        target: globalTarget,
        name: "commit-message",
        state: { claude: "diverged" },
      },
    ]);
    const built = buildDeps({
      inventory: skills("code-review", "commit-message"),
      deployedContent: fake.content,
    });
    built.world.seed({ release: "v0.5.1", skills: ["commit-message"] });
    return { ...built, fake };
  };

  const heldRows = (report: BulkDeployReport) =>
    report.attention.map((row) => ({
      name: row.name,
      confirmedCopyReceipt: row.copyReceipt ?? "",
    }));

  it("names the Global folder of the copy that holds every skill", async () => {
    const { deps } = heldOnGlobal();

    const report = await new DeploySkill(deps).executeBatch({
      names: ["code-review", "commit-message"],
      target: globalTarget,
    });

    expect(report.deployed).toEqual([]);
    const blocking = [
      {
        name: "commit-message",
        verdict: "local-edits",
        folders: ["~/.claude/skills"],
      },
    ];
    expect(report.attention).toEqual([
      expect.objectContaining({
        name: "code-review",
        blockingCopies: blocking,
      }),
      expect.objectContaining({
        name: "commit-message",
        blockingCopies: blocking,
      }),
    ]);
  });

  it("deploys every held skill in one install with each held row's receipt", async () => {
    const { deps, deployed } = heldOnGlobal();
    const deploy = new DeploySkill(deps);
    const held = await deploy.executeBatch({
      names: ["code-review", "commit-message"],
      target: globalTarget,
    });

    const report = await deploy.deployAgain({
      target: globalTarget,
      held: heldRows(held),
    });

    expect(report.deployed).toEqual([
      { name: "code-review", version: "v0.5.1" },
      { name: "commit-message", version: "v0.5.1" },
    ]);
    expect(report.attention).toEqual([]);
    expect(report.report).toEqual({ release: "v0.5.1", places: [] });
    expect(deployed.map((call) => call.skills)).toEqual([
      ["commit-message", "code-review"],
    ]);
  });

  it("holds again when the copy changed after the receipts were minted", async () => {
    const { deps, deployed, fake } = heldOnGlobal();
    const deploy = new DeploySkill(deps);
    const held = await deploy.executeBatch({
      names: ["code-review", "commit-message"],
      target: globalTarget,
    });
    fake.editFile(
      `${fake.treeRoot(globalTarget)}/.claude/skills/commit-message/SKILL.md`,
      "commit-message, edited twice\n",
    );

    const report = await deploy.deployAgain({
      target: globalTarget,
      held: heldRows(held),
    });

    expect(report.deployed).toEqual([]);
    expect(report.attention.map((row) => row.name)).toEqual([
      "code-review",
      "commit-message",
    ]);
    expect(deployed).toEqual([]);
  });

  it("never lets one skill's receipt cover another skill's edited copy", async () => {
    const fake = deployedCopies([
      { target: globalTarget, name: "docs", state: { claude: "diverged" } },
    ]);
    const { deps, deployed } = buildDeps({
      inventory: skills("tdd", "docs"),
      deployedContent: fake.content,
    });
    const deploy = new DeploySkill(deps);
    const refused = await deploy.execute({
      type: "skill",
      name: "docs",
      target: globalTarget,
    });
    if (refused.ok) {
      throw new Error("expected docs to be refused");
    }

    const report = await deploy.deployAgain({
      target: globalTarget,
      held: [
        { name: "tdd", confirmedCopyReceipt: refused.copyReceipt ?? "" },
        { name: "docs", confirmedCopyReceipt: "" },
      ],
    });

    expect(report.deployed).toEqual([{ name: "tdd", version: "v0.5.1" }]);
    expect(report.attention.map((row) => row.name)).toEqual(["docs"]);
    expect(deployed.map((call) => call.skills)).toEqual([["tdd"]]);
  });
});

describe("DeploySkill's Report of every place", () => {
  const skill = (name: string) => ({
    type: "skill" as const,
    name,
    description: name,
    path: `.apm/skills/${name}`,
    pendingRelease: null,
  });
  const everyCopyAtRelease = {
    read: async (input: {
      release: string | null;
      names: readonly string[];
      tools: readonly SupportedTool[];
    }) => ({
      release: input.release,
      places: (["claude", "codex"] as const).map((tool) => ({
        tool,
        path: tool === "claude" ? "~/.claude/skills" : "~/.agents/skills",
        detected: input.tools.includes(tool),
        skills: input.tools.includes(tool)
          ? input.names.map((name) => ({
              name,
              reading: "at-release" as const,
            }))
          : [],
      })),
    }),
  };
  const harnessOf = (diverged: readonly string[]) => ({
    outcomes: everyCopyAtRelease,
    inventory: {
      read: async () => ({
        ok: true as const,
        primitives: [
          skill("tdd"),
          skill("code-review"),
          skill("release-notes"),
        ],
        unreadTypes: [],
      }),
    },
    inventoryGit: {
      skillExistsAtTag: async () => true,
      skillDivergesFromTag: async (_tag: string, name: string) =>
        diverged.includes(name),
      readSkillFilesAtTag: async () => null,
    },
  });
  const stateIn = (report: BulkDeployReport, name: string) =>
    report.report?.places.map((place) => ({
      path: place.path,
      skill: place.skills.find((each) => each.name === name),
    }));

  it("reports a refused skill as refused in every Global folder, though its copy at the release sits there", async () => {
    const { deps } = buildDeps(harnessOf(["code-review"]));

    const report = await new DeploySkill(deps).executeBatch({
      names: ["tdd", "code-review"],
      target: globalTarget,
    });

    expect(stateIn(report, "code-review")).toEqual([
      {
        path: "~/.claude/skills",
        skill: {
          name: "code-review",
          state: "refused",
          reason: "local-diverged-from-tag",
        },
      },
      {
        path: "~/.agents/skills",
        skill: {
          name: "code-review",
          state: "refused",
          reason: "local-diverged-from-tag",
        },
      },
    ]);
    expect(stateIn(report, "tdd")).toEqual([
      { path: "~/.claude/skills", skill: { name: "tdd", state: "written" } },
      { path: "~/.agents/skills", skill: { name: "tdd", state: "written" } },
    ]);
  });

  it.each([
    ["timed-out", "deploy-timed-out"],
    ["failed", "deploy-failed"],
  ] as const)(
    "reports a skill whose install %s as not confirmed, beside one it refused",
    async (reason, error) => {
      const { deps, world } = buildDeps(harnessOf(["code-review"]));
      world.refuseWith({ ok: false, reason });

      const report = await new DeploySkill(deps).executeBatch({
        names: ["tdd", "code-review"],
        target: globalTarget,
      });

      expect(report.failed).toContainEqual({ error, names: ["tdd"] });
      expect(stateIn(report, "tdd")).toEqual([
        {
          path: "~/.claude/skills",
          skill: { name: "tdd", state: "not-confirmed" },
        },
        {
          path: "~/.agents/skills",
          skill: { name: "tdd", state: "not-confirmed" },
        },
      ]);
      expect(stateIn(report, "code-review")?.[0]?.skill).toEqual({
        name: "code-review",
        state: "refused",
        reason: "local-diverged-from-tag",
      });
    },
  );

  it("states each skill in every Global folder when the deploy refuses every skill", async () => {
    const { deps } = buildDeps(harnessOf(["code-review", "release-notes"]));

    const report = await new DeploySkill(deps).executeBatch({
      names: ["code-review", "release-notes"],
      target: globalTarget,
    });

    const refused = (name: string) => ({
      name,
      state: "refused",
      reason: "local-diverged-from-tag",
    });
    expect(report.report).toEqual({
      release: "v0.5.1",
      places: [
        {
          tool: "claude",
          path: "~/.claude/skills",
          detected: true,
          skills: [refused("code-review"), refused("release-notes")],
        },
        {
          tool: "codex",
          path: "~/.agents/skills",
          detected: true,
          skills: [refused("code-review"), refused("release-notes")],
        },
      ],
    });
  });

  it("never reads a skill whose install failed as written by this run, though its copy at the release sits there", async () => {
    const { deps, world } = buildDeps(harnessOf([]));
    world.refuseWith({ ok: false, reason: "failed" });

    const report = await new DeploySkill(deps).executeBatch({
      names: ["tdd"],
      target: globalTarget,
    });

    expect(stateIn(report, "tdd")?.map((place) => place.skill?.state)).toEqual([
      "not-confirmed",
      "not-confirmed",
    ]);
  });

  it("reads a skill the run left alone at the release as already there, not written by this run", async () => {
    const { deps, world } = buildDeps(harnessOf([]));
    world.seed({ release: "v0.5.1", skills: ["release-notes"] });

    const report = await new DeploySkill(deps).executeBatch({
      names: ["tdd"],
      target: globalTarget,
    });

    expect(stateIn(report, "release-notes")?.[0]?.skill).toEqual({
      name: "release-notes",
      state: "already-at-release",
    });
  });
});

describe("DeploySkill's rare failure paths", () => {
  const skills = (...names: string[]) => ({
    read: async () => ({
      ok: true as const,
      primitives: names.map((name) => ({
        type: "skill" as const,
        name,
        description: name,
        path: `.apm/skills/${name}`,
        pendingRelease: null,
      })),
      unreadTypes: [],
    }),
  });
  const reviewLink = {
    kind: "skill-folder" as const,
    path: "/registered/repo/.claude/skills/review",
  };

  it("reports a deploy that did not start when the repository path cannot be resolved", async () => {
    const { deps, deployed } = buildDeps({
      canonicalPath: async () => {
        throw new Error("realpath failed");
      },
    });

    const result = await new DeploySkill(deps).execute({
      type: "skill",
      name: "tdd",
      target: repo("/registered/repo"),
    });

    expect(result).toEqual({ ok: false, error: "deploy-not-started" });
    expect(deployed).toEqual([]);
  });

  it("deploys without a Report when the places cannot be read back", async () => {
    const { deps } = buildDeps({
      outcomes: { read: () => Promise.reject(new Error("disk gone")) },
    });
    const deploy = new DeploySkill(deps);

    const single = await deploy.execute({
      type: "skill",
      name: "tdd",
      target: repo("/registered/repo"),
    });
    const batch = await deploy.executeBatch({
      names: ["tdd"],
      target: repo("/registered/repo"),
    });

    expect(single).toEqual({
      ok: true,
      deployed: { type: "skill", name: "tdd", version: "v0.5.1" },
    });
    expect(batch).toEqual({
      target: repo("/registered/repo"),
      deployed: [{ name: "tdd", version: "v0.5.1" }],
      attention: [],
      failed: [],
    });
  });

  it("refuses a new skill while a link sits in a deployed skill's folder, before apm", async () => {
    const { deps, deployed, world } = buildDeps({
      inventory: skills("tdd", "review"),
      deployedContent: withLinks(async ({ name }) =>
        name === "review" ? reviewLink : null,
      ),
    });
    world.seed({ release: "v0.5.1", skills: ["review"] });

    const result = await new DeploySkill(deps).execute({
      type: "skill",
      name: "tdd",
      target: repo("/registered/repo"),
    });

    expect(result).toEqual({
      ok: false,
      error: "destination-symlinked",
      linked: reviewLink,
    });
    expect(deployed).toEqual([]);
  });

  it("refuses a new skill while a hand-made folder sits under a deployed skill, before apm", async () => {
    const none = deployedCopies([]).content;
    const { deps, deployed, world } = buildDeps({
      inventory: skills("tdd", "review"),
      deployedContent: {
        readLockfile: (target) => none.readLockfile(target),
        classify: async (input) =>
          input.name === "review" ? "hand-made" : none.classify(input),
        contentDigest: (input) => none.contentDigest(input),
        linkedDestination: async () => null,
        handMadeFolders: async ({ name }) =>
          name === "review" ? ["/registered/repo/.claude/skills/review"] : [],
      },
    });
    world.seed({ release: "v0.5.1", skills: ["review"] });

    const result = await new DeploySkill(deps).execute({
      type: "skill",
      name: "tdd",
      target: repo("/registered/repo"),
    });

    expect(result).toEqual({
      ok: false,
      error: "hand-made-skill-folder",
      handMade: ["/registered/repo/.claude/skills/review"],
    });
    expect(deployed).toEqual([]);
  });

  it("ignores a held row for a skill an earlier check refused", async () => {
    let divergent: readonly string[] = [];
    const { deps, deployed } = buildDeps({
      inventory: skills("tdd", "review"),
      deployedContent: editedCopies({ tdd: "diverged" }),
      inventoryGit: {
        skillExistsAtTag: async () => true,
        skillDivergesFromTag: async (_tag, name) => divergent.includes(name),
        readSkillFilesAtTag: async () => null,
      },
    });
    const deploy = new DeploySkill(deps);
    const held = await deploy.executeBatch({
      names: ["tdd"],
      target: repo("/registered/repo"),
    });
    divergent = ["review"];

    const report = await deploy.deployAgain({
      target: repo("/registered/repo"),
      held: [
        {
          name: "tdd",
          confirmedCopyReceipt: held.attention[0]?.copyReceipt ?? "",
        },
        { name: "review", confirmedCopyReceipt: "stale" },
      ],
    });

    expect(report.deployed).toEqual([{ name: "tdd", version: "v0.5.1" }]);
    expect(report.failed).toEqual([
      { error: "local-diverged-from-tag", names: ["review"] },
    ]);
    expect(deployed.map((call) => call.skills)).toEqual([["tdd"]]);
  });

  it("holds a row without a receipt when its copy reads clean after the install", async () => {
    const edited = editedCopies({ review: "diverged" });
    let installs: readonly unknown[] = [];
    const { deps, deployed } = buildDeps({
      inventory: skills("tdd", "review"),
      deployedContent: {
        readLockfile: (target) => edited.readLockfile(target),
        classify: async (input) =>
          installs.length > 0 ? "clean" : edited.classify(input),
        contentDigest: (input) => edited.contentDigest(input),
        linkedDestination: async () => null,
        handMadeFolders: async () => [],
      },
    });
    const deploy = new DeploySkill(deps);
    installs = deployed;

    const report = await deploy.executeBatch({
      names: ["tdd", "review"],
      target: repo("/registered/repo"),
    });

    expect(report.deployed).toEqual([{ name: "tdd", version: "v0.5.1" }]);
    expect(report.attention).toEqual([
      {
        name: "review",
        error: "deployed-diverged-from-lock",
        forceable: true,
      },
    ]);
  });

  it("reports a failed deploy when the pending operation cannot be read after a failure", async () => {
    const { deps } = buildDeps({
      apm: {
        resolveLatestTag: async () => ({ ok: false, reason: "failed" }),
        deploySkill: async () => ({ ok: true }),
      },
    });
    const pending = deps.selection.pending.bind(deps.selection);
    let reads = 0;
    deps.selection.pending = async (key) => {
      reads += 1;
      if (reads > 1) {
        throw new Error("config unreadable");
      }
      return pending(key);
    };

    const result = await new DeploySkill(deps).execute({
      type: "skill",
      name: "tdd",
      target: repo("/registered/repo"),
    });

    expect(result).toEqual({ ok: false, error: "deploy-failed" });
  });

  it("classifies an unmanaged conflict with no hand-made folder by the operation it left", async () => {
    const { deps, world } = buildDeps();
    world.refuseWith({ ok: false, reason: "unmanaged-conflict" });

    const result = await new DeploySkill(deps).execute({
      type: "skill",
      name: "tdd",
      target: repo("/registered/repo"),
    });

    expect(result).toEqual({ ok: false, error: "deploy-failed" });
  });

  it("names a link that appears only once the install runs", async () => {
    let installs: readonly unknown[] = [];
    const { deps, deployed, world } = buildDeps({
      deployedContent: withLinks(async () =>
        installs.length > 0
          ? {
              kind: "skill-folder",
              path: "/registered/repo/.claude/skills/tdd",
            }
          : null,
      ),
    });
    installs = deployed;
    world.refuseWith({ ok: false, reason: "destination-symlinked" });

    const result = await new DeploySkill(deps).execute({
      type: "skill",
      name: "tdd",
      target: repo("/registered/repo"),
    });

    expect(result).toEqual({
      ok: false,
      error: "destination-symlinked",
      linked: {
        kind: "skill-folder",
        path: "/registered/repo/.claude/skills/tdd",
      },
    });
  });
});
