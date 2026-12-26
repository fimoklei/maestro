import { describe, expect, it } from "vitest";
import type {
  DeployedContentState,
  DeployTarget,
  LinkedDestination,
} from "./deploy-skill";
import type { SupportedTool } from "./deploy-tools";
import {
  type CopyStates,
  inMemoryDeployedContent,
  placedOnRead,
  type ToolCopyState,
} from "./deployed-content.fake";
import type { DeployedRefLookup } from "./deployed-ref";
import { DEFAULT_GLOBAL_LAYOUT } from "./global-layout.fake";
import { InFlightLocks } from "./in-flight-locks";
import { LocalCopyGuard } from "./local-copy-guard";
import type { RemoveToolCheck, RemoveWarning } from "./remove-check";
import { RemoveDeployedSkill } from "./remove-deployed-skill";

const VERSION = "v0.5.1";
const REF = `github.com/acme/harness/.apm/skills/tdd#${VERSION}`;

const REPO_SCOPE = { kind: "repo" } as const;
const GLOBAL_SCOPE = { kind: "global", tools: ["claude", "codex"] } as const;
const CODEX_SCOPE = { kind: "global", tools: ["codex"] } as const;

const removeTdd = {
  type: "skill",
  name: "tdd",
  target: { kind: "repo", repoPath: "/repo" } as DeployTarget,
};

const removeTddGlobally = {
  type: "skill",
  name: "tdd",
  target: { kind: "global" } as DeployTarget,
};

const preflightOk = (warning: RemoveWarning | null) => ({
  ok: true,
  check: { scope: "repo", warning },
  receipt: expect.any(String),
});

const globalPreflightOk = (tools: RemoveToolCheck[]) => ({
  ok: true,
  check: { scope: "global", tools },
  receipt: expect.any(String),
});

type Overrides = {
  registered?: boolean;
  isRegistered?: (path: string) => Promise<boolean>;
  lookup?: DeployedRefLookup;
  lookupFor?: (target: DeployTarget) => DeployedRefLookup | undefined;
  removed?: boolean | "timed-out" | "destination-symlinked";
  linkedAfterUninstall?: LinkedDestination;
  afterApmRemove?: (copies: ReturnType<typeof inMemoryDeployedContent>) => void;
  locks?: InFlightLocks;
  canonicalPath?: (path: string) => Promise<string>;
  deployedState?: DeployedContentState;
  deployedStateForScope?: (
    tools: readonly SupportedTool[] | undefined,
  ) => DeployedContentState;
  detectedTools?: SupportedTool[];
  detectTools?: () => Promise<SupportedTool[]>;
  probeThrows?: boolean;
  deployments?: { target: string; value: string }[];
  formerCopies?: Record<string, ToolCopyState>;
};

function buildUseCase(overrides: Overrides = {}) {
  const calls: {
    lookups: string[];
    removes: { target: DeployTarget; ref: string }[];
    classifies: { target: DeployTarget; tools?: readonly SupportedTool[] }[];
  } = { lookups: [], removes: [], classifies: [] };
  const copies = inMemoryDeployedContent();
  const placed = new Set<string>();
  const placeCopy = (target: DeployTarget, name: string) => {
    const key = `${copies.treeRoot(target)}/${name}`;
    if (placed.has(key)) {
      return false;
    }
    placed.add(key);
    copies.setCopy(
      target,
      name,
      copyStatesOf(overrides),
      overrides.formerCopies,
    );
    return true;
  };
  const onRead = placedOnRead(copies.content, placeCopy);
  if (overrides.deployments !== undefined) {
    onRead.place({ kind: "global" }, "tdd");
  }
  let apmRan = false;
  const deployedContent = {
    readLockfile: async (target: DeployTarget) => {
      const reading = await onRead.readLockfile(target);
      return reading === "missing" || !reading.ok
        ? reading
        : { ...reading, deployments: overrides.deployments ?? [] };
    },
    classify: async (input: Parameters<typeof copies.content.classify>[0]) => {
      calls.classifies.push({ target: input.target, tools: input.tools });
      if (overrides.probeThrows && apmRan) {
        throw new Error("probe failed");
      }
      return onRead.classify(input);
    },
    contentDigest: async (input: {
      target: DeployTarget;
      name: string;
      tools?: readonly SupportedTool[];
    }) => {
      onRead.place(input.target, input.name);
      return copies.content.contentDigest(input);
    },
    linkedDestination: async () =>
      apmRan ? (overrides.linkedAfterUninstall ?? null) : null,
    handMadeFolders: async (
      input: Parameters<typeof copies.content.handMadeFolders>[0],
    ) => {
      onRead.place(input.target, input.name);
      return copies.content.handMadeFolders(input);
    },
  };
  const useCase = new RemoveDeployedSkill({
    platform: "linux",
    registry: {
      isRegistered:
        overrides.isRegistered ?? (async () => overrides.registered ?? true),
    },
    deployedRef: {
      resolve: async ({ target, name }) => {
        calls.lookups.push(name);
        return (
          overrides.lookupFor?.(target) ??
          overrides.lookup ?? { ok: true, ref: REF, version: VERSION }
        );
      },
    },
    copyGuard: new LocalCopyGuard({ content: deployedContent }),
    deployedContent,
    apm: {
      removeSkill: async ({ target, ref }) => {
        calls.removes.push({ target, ref });
        apmRan = true;
        overrides.afterApmRemove?.(copies);
        if (
          overrides.removed === "timed-out" ||
          overrides.removed === "destination-symlinked"
        ) {
          return { ok: false, reason: overrides.removed };
        }
        return (overrides.removed ?? true) ? { ok: true } : { ok: false };
      },
    },
    globalLayout: () => DEFAULT_GLOBAL_LAYOUT,
    toolPresence: {
      detectGlobalTools:
        overrides.detectTools ??
        (async () => overrides.detectedTools ?? ["claude", "codex"]),
    },
    canonicalPath: overrides.canonicalPath ?? (async (path) => path),
    locks: overrides.locks ?? new InFlightLocks(),
  });
  return { useCase, calls, copies };
}

function copyStatesOf(overrides: Overrides): CopyStates {
  if (overrides.deployedStateForScope === undefined) {
    return overrides.deployedState ?? "clean";
  }
  const toolCopy = (state: DeployedContentState): ToolCopyState =>
    state === "diverged" || state === "unverifiable" || state === "not-deployed"
      ? state
      : "clean";
  return {
    claude: toolCopy(overrides.deployedStateForScope(["claude"])),
    codex: toolCopy(overrides.deployedStateForScope(["codex"])),
  };
}

async function receiptFor(
  useCase: RemoveDeployedSkill,
  request: { type: string; name: string; target: DeployTarget },
) {
  const preflight = await useCase.preflight(request);
  return preflight.ok ? preflight.receipt : undefined;
}

async function confirmedExecute(
  useCase: RemoveDeployedSkill,
  request: { type: string; name: string; target: DeployTarget },
) {
  return useCase.execute({
    ...request,
    confirmedRemovalReceipt: await receiptFor(useCase, request),
  });
}

describe("RemoveDeployedSkill", () => {
  it("hands apm the tag-pinned ref the lockfile records", async () => {
    const { useCase, calls } = buildUseCase();

    await expect(confirmedExecute(useCase, removeTdd)).resolves.toMatchObject({
      ok: true,
      removed: {
        type: "skill",
        name: "tdd",
        version: VERSION,
        scope: REPO_SCOPE,
      },
    });
    expect(calls.removes).toEqual([{ target: removeTdd.target, ref: REF }]);
  });

  it("reports the version it removed, not the one the caller had in view", async () => {
    const { useCase } = buildUseCase({
      lookup: {
        ok: true,
        ref: "github.com/acme/harness/.apm/skills/tdd#v0.9.0",
        version: "v0.9.0",
      },
    });

    await expect(confirmedExecute(useCase, removeTdd)).resolves.toMatchObject({
      ok: true,
      removed: {
        type: "skill",
        name: "tdd",
        version: "v0.9.0",
        scope: { kind: "repo" },
      },
    });
  });

  it("reports the detected tools a global removal ran against", async () => {
    const { useCase } = buildUseCase({ detectedTools: ["claude"] });

    await expect(
      confirmedExecute(useCase, removeTddGlobally),
    ).resolves.toMatchObject({
      ok: true,
      removed: {
        type: "skill",
        name: "tdd",
        version: VERSION,
        scope: { kind: "global", tools: ["claude"] },
      },
    });
  });

  it("refuses a primitive type other than a skill", async () => {
    const { useCase, calls } = buildUseCase();

    await expect(
      useCase.execute({ ...removeTdd, type: "hook" }),
    ).resolves.toEqual({ ok: false, error: "unsupported-primitive-type" });
    expect(calls.removes).toEqual([]);
  });

  it("refuses a name that is not a lowercase slug", async () => {
    const { useCase, calls } = buildUseCase();

    await expect(
      useCase.execute({ ...removeTdd, name: "../../etc" }),
    ).resolves.toEqual({ ok: false, error: "invalid-name" });
    expect(calls.removes).toEqual([]);
  });

  it("refuses a repo that is not registered, before reading anything", async () => {
    const { useCase, calls } = buildUseCase({ registered: false });

    await expect(useCase.execute(removeTdd)).resolves.toEqual({
      ok: false,
      error: "repo-not-registered",
    });
    expect(calls.lookups).toEqual([]);
    expect(calls.removes).toEqual([]);
  });

  it("reports a skill the target does not carry as not deployed", async () => {
    const { useCase, calls } = buildUseCase({
      lookup: { ok: false, reason: "not-deployed" },
    });

    await expect(useCase.execute(removeTdd)).resolves.toEqual({
      ok: false,
      error: "not-deployed",
    });
    expect(calls.removes).toEqual([]);
  });

  it("surfaces a malformed lockfile instead of removing blind", async () => {
    const { useCase, calls } = buildUseCase({
      lookup: { ok: false, reason: "lockfile-malformed" },
    });

    await expect(useCase.execute(removeTdd)).resolves.toEqual({
      ok: false,
      error: "lockfile-malformed",
    });
    expect(calls.removes).toEqual([]);
  });

  it("refuses when the ref cannot be rebuilt from the lockfile entry", async () => {
    const { useCase, calls } = buildUseCase({
      lookup: { ok: false, reason: "ref-unresolvable" },
    });

    await expect(useCase.execute(removeTdd)).resolves.toEqual({
      ok: false,
      error: "ref-unresolvable",
    });
    expect(calls.removes).toEqual([]);
  });

  it("refuses a copy with local edits before apm runs", async () => {
    const { useCase, calls } = buildUseCase({ deployedState: "diverged" });

    await expect(useCase.execute(removeTdd)).resolves.toEqual({
      ok: false,
      error: "deployed-diverged-from-lock",
    });
    expect(calls.removes).toEqual([]);
  });

  it("removes a copy whose edits cannot be checked once the user has confirmed", async () => {
    const { useCase, calls } = buildUseCase({ deployedState: "unverifiable" });
    const confirmedRemovalReceipt = await receiptFor(useCase, removeTdd);

    await expect(
      useCase.execute({ ...removeTdd, confirmedRemovalReceipt }),
    ).resolves.toMatchObject({
      ok: true,
      removed: {
        type: "skill",
        name: "tdd",
        version: VERSION,
        scope: REPO_SCOPE,
      },
    });
    expect(calls.removes).toEqual([{ target: removeTdd.target, ref: REF }]);
  });

  it("refuses a copy whose edits cannot be ruled out when nothing proves the cost was stated", async () => {
    const { useCase, calls } = buildUseCase({ deployedState: "unverifiable" });

    await expect(useCase.execute(removeTdd)).resolves.toEqual({
      ok: false,
      error: "cost-not-acknowledged",
      check: { scope: "repo", warning: "cannot-verify-local-edits" },
      receipt: expect.any(String),
    });
    expect(calls.removes).toEqual([]);
  });

  it("refuses a receipt a caller merely guessed", async () => {
    const { useCase, calls } = buildUseCase({ deployedState: "unverifiable" });

    await expect(
      useCase.execute({
        ...removeTdd,
        confirmedRemovalReceipt: "a".repeat(64),
      }),
    ).resolves.toMatchObject({ ok: false, error: "cost-not-acknowledged" });
    expect(calls.removes).toEqual([]);
  });

  it("refuses a receipt priced for a different skill", async () => {
    const { useCase, calls } = buildUseCase({ deployedState: "unverifiable" });
    const otherSkill = await receiptFor(useCase, {
      ...removeTdd,
      name: "jobs",
    });

    await expect(
      useCase.execute({ ...removeTdd, confirmedRemovalReceipt: otherSkill }),
    ).resolves.toMatchObject({ ok: false, error: "cost-not-acknowledged" });
    expect(calls.removes).toEqual([]);
  });

  it("refuses a receipt priced for a different target", async () => {
    const { useCase, calls } = buildUseCase({ deployedState: "unverifiable" });
    const otherTarget = await receiptFor(useCase, removeTddGlobally);

    await expect(
      useCase.execute({ ...removeTdd, confirmedRemovalReceipt: otherTarget }),
    ).resolves.toMatchObject({ ok: false, error: "cost-not-acknowledged" });
    expect(calls.removes).toEqual([]);
  });

  it("refuses the global copy's local edits on the same terms", async () => {
    const { useCase, calls } = buildUseCase({ deployedState: "diverged" });

    await expect(useCase.execute(removeTddGlobally)).resolves.toEqual({
      ok: false,
      error: "deployed-diverged-from-lock",
      folders: ["~/.claude/skills", "~/.agents/skills"],
    });
    expect(calls.removes).toEqual([]);
  });

  it("refuses a deployed copy it cannot read", async () => {
    const { useCase, calls } = buildUseCase({ deployedState: "unreadable" });

    await expect(useCase.execute(removeTdd)).resolves.toEqual({
      ok: false,
      error: "deployed-unreadable",
    });
    expect(calls.removes).toEqual([]);
  });

  it("refuses when the lockfile the guard reads does not parse", async () => {
    const { useCase, calls } = buildUseCase({
      deployedState: "lockfile-malformed",
    });

    await expect(useCase.execute(removeTdd)).resolves.toEqual({
      ok: false,
      error: "lockfile-malformed",
    });
    expect(calls.removes).toEqual([]);
  });

  it("removes a copy the guard found untouched on disk", async () => {
    const { useCase, calls } = buildUseCase({ deployedState: "not-deployed" });

    await expect(confirmedExecute(useCase, removeTdd)).resolves.toMatchObject({
      ok: true,
      removed: {
        type: "skill",
        name: "tdd",
        version: VERSION,
        scope: REPO_SCOPE,
      },
    });
    expect(calls.removes).toEqual([{ target: removeTdd.target, ref: REF }]);
  });

  it("fails closed when apm did not prove the removal", async () => {
    const { useCase } = buildUseCase({ removed: false });

    await expect(confirmedExecute(useCase, removeTdd)).resolves.toMatchObject({
      ok: false,
      error: "remove-failed",
    });
  });

  it("reports a timed-out uninstall of a per-skill package apart from a failed one", async () => {
    const { useCase } = buildUseCase({ removed: "timed-out" });

    await expect(confirmedExecute(useCase, removeTdd)).resolves.toMatchObject({
      ok: false,
      error: "remove-timed-out-unrecorded",
    });
  });

  it("names the link apm refused when Maestro's check finds it too", async () => {
    const linked: LinkedDestination = {
      kind: "tool-folder",
      path: "/repo/.claude/skills",
    };
    const { useCase } = buildUseCase({
      removed: "destination-symlinked",
      linkedAfterUninstall: linked,
    });

    await expect(confirmedExecute(useCase, removeTdd)).resolves.toMatchObject({
      ok: false,
      error: "destination-symlinked",
      linked,
    });
  });

  it("reports a failed removal when apm names a link Maestro's check cannot find", async () => {
    const { useCase } = buildUseCase({ removed: "destination-symlinked" });

    await expect(confirmedExecute(useCase, removeTdd)).resolves.toMatchObject({
      ok: false,
      error: "remove-failed",
    });
  });

  it("owns an apm driver that throws, never leaking it as a rejection", async () => {
    const copies = inMemoryDeployedContent();
    const useCase = new RemoveDeployedSkill({
      platform: "linux",
      registry: { isRegistered: async () => true },
      deployedRef: {
        resolve: async () => ({ ok: true, ref: REF, version: VERSION }),
      },
      copyGuard: new LocalCopyGuard({ content: copies.content }),
      deployedContent: copies.content,
      apm: {
        removeSkill: async () => {
          throw new Error("apm exploded");
        },
      },
      globalLayout: () => DEFAULT_GLOBAL_LAYOUT,
      toolPresence: { detectGlobalTools: async () => ["claude"] },
      canonicalPath: async (path) => path,
      locks: new InFlightLocks(),
    });

    await expect(confirmedExecute(useCase, removeTdd)).resolves.toEqual({
      ok: false,
      error: "remove-failed",
    });
  });

  it("refuses while another apm write to the same repo is in flight", async () => {
    const locks = new InFlightLocks();
    const { useCase } = buildUseCase({ locks });

    const held = locks.run("/repo", () => new Promise<void>(() => undefined));
    void held;

    await expect(useCase.execute(removeTdd)).resolves.toEqual({
      ok: false,
      error: "remove-in-progress",
    });
  });

  it("locks on the canonical path, so a symlinked spelling cannot sidestep it", async () => {
    const locks = new InFlightLocks();
    const { useCase } = buildUseCase({
      locks,
      canonicalPath: async () => "/real/repo",
    });

    void locks.run("/real/repo", () => new Promise<void>(() => undefined));

    await expect(
      useCase.execute({
        ...removeTdd,
        target: { kind: "repo", repoPath: "/link/to/repo" },
      }),
    ).resolves.toEqual({ ok: false, error: "remove-in-progress" });
  });

  it("prices a removal while another apm write holds the repo's lock", async () => {
    const locks = new InFlightLocks();
    const { useCase } = buildUseCase({ locks });

    void locks.run("/repo", () => new Promise<void>(() => undefined));

    await expect(useCase.preflight(removeTdd)).resolves.toEqual(
      preflightOk(null),
    );
  });
});

describe("RemoveDeployedSkill when the copy changed since it was priced", () => {
  function racingUseCase(overrides: Overrides = {}) {
    const built = buildUseCase(overrides);
    return {
      ...built,
      loseBaseline: () =>
        built.copies.setCopy(removeTdd.target, "tdd", "unverifiable"),
      edit: () =>
        built.copies.editFile("/repo/.claude/skills/tdd/SKILL.md", "edited\n"),
    };
  }

  it("removes nothing and states the cost it found instead", async () => {
    const { useCase, calls, loseBaseline } = racingUseCase();
    const confirmedRemovalReceipt = await receiptFor(useCase, removeTdd);
    loseBaseline();

    await expect(
      useCase.execute({ ...removeTdd, confirmedRemovalReceipt }),
    ).resolves.toEqual({
      ok: false,
      error: "cost-not-acknowledged",
      check: { scope: "repo", warning: "cannot-verify-local-edits" },
      receipt: expect.any(String),
    });
    expect(calls.removes).toEqual([]);
  });

  it("refuses outright when the copy gained local edits since it was priced", async () => {
    const { useCase, calls, edit } = racingUseCase();
    const confirmedRemovalReceipt = await receiptFor(useCase, removeTdd);
    edit();

    await expect(
      useCase.execute({ ...removeTdd, confirmedRemovalReceipt }),
    ).resolves.toEqual({ ok: false, error: "deployed-diverged-from-lock" });
    expect(calls.removes).toEqual([]);
  });

  it("hands back a receipt the same removal can be confirmed with", async () => {
    const { useCase, calls, loseBaseline } = racingUseCase();
    const stale = await receiptFor(useCase, removeTdd);
    loseBaseline();
    const refused = await useCase.execute({
      ...removeTdd,
      confirmedRemovalReceipt: stale,
    });

    await expect(
      useCase.execute({
        ...removeTdd,
        confirmedRemovalReceipt: refused.ok ? undefined : refused.receipt,
      }),
    ).resolves.toMatchObject({
      ok: true,
      removed: {
        type: "skill",
        name: "tdd",
        version: VERSION,
        scope: REPO_SCOPE,
      },
    });
    expect(calls.removes).toEqual([{ target: removeTdd.target, ref: REF }]);
  });

  it("refuses when one tool's global copy changed and the others did not", async () => {
    const { useCase, calls, copies } = buildUseCase({
      detectedTools: ["claude", "codex"],
      deployedStateForScope: (tools) =>
        tools?.[0] === "claude" ? "not-deployed" : "clean",
    });
    const confirmedRemovalReceipt = await receiptFor(
      useCase,
      removeTddGlobally,
    );
    copies.setCopy({ kind: "global" }, "tdd", {
      claude: "not-deployed",
      codex: "unverifiable",
    });

    await expect(
      useCase.execute({ ...removeTddGlobally, confirmedRemovalReceipt }),
    ).resolves.toEqual({
      ok: false,
      error: "cost-not-acknowledged",
      check: {
        scope: "global",
        tools: [
          {
            tool: "claude",
            path: "~/.claude/skills",
            detected: true,
            warning: null,
          },
          {
            tool: "codex",
            path: "~/.agents/skills",
            detected: true,
            warning: "cannot-verify-local-edits",
          },
        ],
      },
      receipt: expect.any(String),
    });
    expect(calls.removes).toEqual([]);
  });

  it("refuses a removal that acknowledges no cost at all", async () => {
    const { useCase, calls } = buildUseCase({ deployedState: "clean" });

    await expect(useCase.execute(removeTdd)).resolves.toEqual({
      ok: false,
      error: "cost-not-acknowledged",
      check: { scope: "repo", warning: null },
      receipt: expect.any(String),
    });
    expect(calls.removes).toEqual([]);
  });

  it("goes ahead when the copy still reads the way it was priced", async () => {
    const { useCase, calls } = buildUseCase({ deployedState: "unverifiable" });

    await expect(confirmedExecute(useCase, removeTdd)).resolves.toMatchObject({
      ok: true,
    });
    expect(calls.removes).toEqual([{ target: removeTdd.target, ref: REF }]);
  });
});

describe("RemoveDeployedSkill on the global target", () => {
  it("removes the skill in one action, naming the global scope to apm", async () => {
    const { useCase, calls } = buildUseCase();

    await expect(
      confirmedExecute(useCase, removeTddGlobally),
    ).resolves.toMatchObject({
      ok: true,
      removed: {
        type: "skill",
        name: "tdd",
        version: VERSION,
        scope: GLOBAL_SCOPE,
      },
    });
    expect(calls.removes).toEqual([{ target: { kind: "global" }, ref: REF }]);
  });

  it("never asks the repo registry about a request that carries no path", async () => {
    const { useCase, calls } = buildUseCase({ registered: false });

    await expect(
      confirmedExecute(useCase, removeTddGlobally),
    ).resolves.toMatchObject({
      ok: true,
      removed: {
        type: "skill",
        name: "tdd",
        version: VERSION,
        scope: GLOBAL_SCOPE,
      },
    });
    expect(calls.removes).toHaveLength(1);
  });

  it("lists a former Claude Code folder its named uninstall deletes", async () => {
    const { useCase } = buildUseCase({
      detectedTools: ["claude", "codex"],
      deployments: [
        { target: "claude", value: ".claude-work/skills/tdd/SKILL.md" },
        { target: "claude", value: ".claude-old/skills/other/SKILL.md" },
      ],
    });

    const preflight = await useCase.preflight(removeTddGlobally);

    expect(preflight.ok && preflight.check).toEqual({
      scope: "global",
      tools: [
        {
          tool: "claude",
          path: "~/.claude/skills",
          detected: true,
          warning: null,
        },
        {
          tool: "codex",
          path: "~/.agents/skills",
          detected: true,
          warning: null,
        },
        {
          tool: "claude",
          path: "~/.claude-work/skills",
          detected: false,
          former: true,
          warning: null,
        },
      ],
    });
  });

  it("refuses the check over local edits in a former Claude Code folder", async () => {
    const { useCase, calls } = buildUseCase({
      deployments: [
        { target: "claude", value: ".claude-work/skills/tdd/SKILL.md" },
      ],
      formerCopies: { ".claude-work": "diverged" },
    });

    await expect(useCase.preflight(removeTddGlobally)).resolves.toEqual({
      ok: false,
      error: "deployed-diverged-from-lock",
      folders: ["~/.claude-work/skills"],
      former: ["~/.claude-work/skills"],
    });
    await expect(useCase.execute(removeTddGlobally)).resolves.toMatchObject({
      ok: false,
      error: "deployed-diverged-from-lock",
    });
    expect(calls.removes).toEqual([]);
  });

  it("warns that a former Claude Code folder's copy cannot be checked", async () => {
    const { useCase } = buildUseCase({
      detectedTools: ["claude"],
      deployments: [
        { target: "claude", value: ".claude-work/skills/tdd/SKILL.md" },
      ],
      formerCopies: { ".claude-work": "unverifiable" },
    });

    const preflight = await useCase.preflight(removeTddGlobally);

    expect(preflight.ok && preflight.check).toMatchObject({
      tools: expect.arrayContaining([
        {
          tool: "claude",
          path: "~/.claude-work/skills",
          detected: false,
          former: true,
          warning: "cannot-verify-local-edits",
        },
      ]),
    });
  });

  it("lists an undetected tool's copy its named uninstall deletes", async () => {
    const { useCase } = buildUseCase({
      detectedTools: ["claude"],
      deployedState: "unverifiable",
    });

    await expect(useCase.preflight(removeTddGlobally)).resolves.toEqual(
      globalPreflightOk([
        {
          tool: "claude",
          path: "~/.claude/skills",
          detected: true,
          warning: "cannot-verify-local-edits",
        },
        {
          tool: "codex",
          path: "~/.agents/skills",
          detected: false,
          warning: "cannot-verify-local-edits",
        },
      ]),
    );
  });

  it("refuses when the machine has no detected tool to remove from", async () => {
    const { useCase, calls } = buildUseCase({ detectedTools: [] });

    await expect(useCase.execute(removeTddGlobally)).resolves.toEqual({
      ok: false,
      error: "no-supported-tool",
    });
    expect(calls.removes).toEqual([]);
  });

  it("refuses while another global apm write is in flight", async () => {
    const locks = new InFlightLocks();
    const { useCase } = buildUseCase({ locks });

    void locks.run("global", () => new Promise<void>(() => undefined));

    await expect(useCase.execute(removeTddGlobally)).resolves.toEqual({
      ok: false,
      error: "remove-in-progress",
    });
  });

  it("owns a tool probe that throws instead of removing from an unknown scope", async () => {
    const { useCase, calls } = buildUseCase({
      detectTools: async () => {
        throw new Error("home unreadable");
      },
    });

    await expect(useCase.execute(removeTddGlobally)).resolves.toEqual({
      ok: false,
      error: "remove-failed",
    });
    expect(calls.removes).toEqual([]);
  });

  it("refuses the check on a global copy with local edits just as it does per repo", async () => {
    const { useCase } = buildUseCase({ deployedState: "diverged" });

    await expect(useCase.preflight(removeTddGlobally)).resolves.toEqual({
      ok: false,
      error: "deployed-diverged-from-lock",
      folders: ["~/.claude/skills", "~/.agents/skills"],
    });
  });

  it("refuses the check when only one tool's copy carries local edits", async () => {
    const { useCase } = buildUseCase({
      detectedTools: ["claude", "codex"],
      deployedStateForScope: (tools) =>
        tools?.[0] === "codex" ? "diverged" : "clean",
    });

    await expect(useCase.preflight(removeTddGlobally)).resolves.toEqual({
      ok: false,
      error: "deployed-diverged-from-lock",
      folders: ["~/.agents/skills"],
    });
  });

  it("asks the check about each detected tool, scoped to that tool's copy", async () => {
    const { useCase, calls } = buildUseCase({
      detectedTools: ["claude", "codex"],
    });

    await useCase.preflight(removeTddGlobally);

    expect(calls.classifies).toEqual(
      expect.arrayContaining([
        { target: { kind: "global" }, tools: ["claude"] },
        { target: { kind: "global" }, tools: ["codex"] },
      ]),
    );
  });

  it("names the cost against the tool whose copy carries it, and no other", async () => {
    const { useCase } = buildUseCase({
      detectedTools: ["claude", "codex"],
      deployedStateForScope: (tools) =>
        tools?.[0] === "codex" ? "unverifiable" : "not-deployed",
    });

    await expect(useCase.preflight(removeTddGlobally)).resolves.toEqual(
      globalPreflightOk([
        {
          tool: "claude",
          path: "~/.claude/skills",
          detected: true,
          warning: null,
        },
        {
          tool: "codex",
          path: "~/.agents/skills",
          detected: true,
          warning: "cannot-verify-local-edits",
        },
      ]),
    );
  });

  it("reports a tool whose copy cannot be read as unchecked, and still answers for the rest", async () => {
    const { useCase, copies } = buildUseCase({
      detectedTools: ["claude", "codex"],
    });
    copies.tree.setUnreadable(
      `${copies.treeRoot({ kind: "global" })}/.claude/skills/tdd`,
    );

    await expect(useCase.preflight(removeTddGlobally)).resolves.toEqual(
      globalPreflightOk([
        {
          tool: "claude",
          path: "~/.claude/skills",
          detected: true,
          warning: "check-did-not-run",
        },
        {
          tool: "codex",
          path: "~/.agents/skills",
          detected: true,
          warning: null,
        },
      ]),
    );
  });

  it("refuses the check too when no tool is detected", async () => {
    const { useCase, calls } = buildUseCase({ detectedTools: [] });

    await expect(useCase.preflight(removeTddGlobally)).resolves.toEqual({
      ok: false,
      error: "no-supported-tool",
    });
    expect(calls.classifies).toEqual([]);
  });

  it("reports a tool probe that threw, never guessing the copy clean", async () => {
    const { useCase } = buildUseCase({
      detectTools: async () => {
        throw new Error("home unreadable");
      },
    });

    await expect(useCase.preflight(removeTddGlobally)).resolves.toEqual({
      ok: false,
      error: "preflight-failed",
    });
  });
});

describe("RemoveDeployedSkill on a machine without Claude Code", () => {
  it("refuses the check over local edits in an undetected tool's copy", async () => {
    const { useCase } = buildUseCase({
      detectedTools: ["codex"],
      deployedStateForScope: (tools) =>
        tools?.[0] === "claude" ? "diverged" : "clean",
    });

    await expect(useCase.preflight(removeTddGlobally)).resolves.toEqual({
      ok: false,
      error: "deployed-diverged-from-lock",
      folders: ["~/.claude/skills"],
      notWritten: ["~/.claude/skills"],
    });
  });

  it("removes the skill on the receipt its own check minted", async () => {
    const { useCase } = buildUseCase({
      detectedTools: ["codex"],
      deployedState: "unverifiable",
    });

    await expect(
      confirmedExecute(useCase, removeTddGlobally),
    ).resolves.toMatchObject({
      ok: true,
      removed: {
        type: "skill",
        name: "tdd",
        version: VERSION,
        scope: CODEX_SCOPE,
      },
    });
  });
});

describe("RemoveDeployedSkill.preflight", () => {
  it("refuses a copy with local edits, offering nothing to confirm", async () => {
    const { useCase, calls } = buildUseCase({ deployedState: "diverged" });

    await expect(useCase.preflight(removeTdd)).resolves.toEqual({
      ok: false,
      error: "deployed-diverged-from-lock",
    });
    expect(calls.removes).toEqual([]);
  });

  it("warns separately when there is no baseline to verify against", async () => {
    const { useCase } = buildUseCase({ deployedState: "unverifiable" });

    await expect(useCase.preflight(removeTdd)).resolves.toEqual(
      preflightOk("cannot-verify-local-edits"),
    );
  });

  it("says the copy could not be checked when it cannot be read", async () => {
    const { useCase } = buildUseCase({ deployedState: "unreadable" });

    await expect(useCase.preflight(removeTdd)).resolves.toEqual(
      preflightOk("check-did-not-run"),
    );
  });

  it("says the same when the lockfile the check reads does not parse", async () => {
    const { useCase } = buildUseCase({ deployedState: "lockfile-malformed" });

    await expect(useCase.preflight(removeTdd)).resolves.toEqual(
      preflightOk("check-did-not-run"),
    );
  });

  it("warns about nothing when the copy still matches the lockfile", async () => {
    const { useCase } = buildUseCase({ deployedState: "clean" });

    await expect(useCase.preflight(removeTdd)).resolves.toEqual(
      preflightOk(null),
    );
  });

  it("warns about nothing when there is no copy on disk to lose", async () => {
    const { useCase } = buildUseCase({ deployedState: "not-deployed" });

    await expect(useCase.preflight(removeTdd)).resolves.toEqual(
      preflightOk(null),
    );
  });

  it("refuses an unregistered repo before reading anything", async () => {
    const classified: string[] = [];
    const copies = inMemoryDeployedContent();
    const watched = {
      readLockfile: (target: DeployTarget) =>
        copies.content.readLockfile(target),
      classify: (input: Parameters<typeof copies.content.classify>[0]) => {
        classified.push(input.name);
        return copies.content.classify(input);
      },
      contentDigest: (
        input: Parameters<typeof copies.content.contentDigest>[0],
      ) => copies.content.contentDigest(input),
      linkedDestination: async () => null,
      handMadeFolders: async () => [],
    };
    const useCase = new RemoveDeployedSkill({
      platform: "linux",
      registry: { isRegistered: async () => false },
      deployedRef: {
        resolve: async () => ({ ok: true, ref: REF, version: VERSION }),
      },
      copyGuard: new LocalCopyGuard({ content: watched }),
      deployedContent: watched,
      apm: { removeSkill: async () => ({ ok: true }) },
      globalLayout: () => DEFAULT_GLOBAL_LAYOUT,
      toolPresence: { detectGlobalTools: async () => ["claude"] },
      canonicalPath: async (path) => path,
      locks: new InFlightLocks(),
    });

    await expect(useCase.preflight(removeTdd)).resolves.toEqual({
      ok: false,
      error: "repo-not-registered",
    });
    expect(classified).toEqual([]);
  });

  it("refuses a name that is not a lowercase slug", async () => {
    const { useCase } = buildUseCase();

    await expect(
      useCase.preflight({ ...removeTdd, name: "../../etc" }),
    ).resolves.toEqual({ ok: false, error: "invalid-name" });
  });

  it("refuses a primitive type other than a skill", async () => {
    const { useCase } = buildUseCase();

    await expect(
      useCase.preflight({ ...removeTdd, type: "hook" }),
    ).resolves.toEqual({ ok: false, error: "unsupported-primitive-type" });
  });

  it("prices a classification that threw as unread, never guessing it clean", async () => {
    const useCase = new RemoveDeployedSkill({
      platform: "linux",
      registry: { isRegistered: async () => true },
      deployedRef: {
        resolve: async () => ({ ok: true, ref: REF, version: VERSION }),
      },
      copyGuard: new LocalCopyGuard({
        content: {
          readLockfile: async () => "missing" as const,
          classify: async () => {
            throw new Error("disk exploded");
          },
          contentDigest: async () => null,
          linkedDestination: async () => null,
          handMadeFolders: async () => [],
        },
      }),
      deployedContent: {
        readLockfile: async () => "missing" as const,
        classify: async () => {
          throw new Error("disk exploded");
        },
        contentDigest: async () => null,
        linkedDestination: async () => null,
        handMadeFolders: async () => [],
      },
      apm: { removeSkill: async () => ({ ok: true }) },
      globalLayout: () => DEFAULT_GLOBAL_LAYOUT,
      toolPresence: { detectGlobalTools: async () => ["claude"] },
      canonicalPath: async (path) => path,
      locks: new InFlightLocks(),
    });

    await expect(useCase.preflight(removeTdd)).resolves.toMatchObject({
      ok: true,
      check: { scope: "repo", warning: "check-did-not-run" },
    });
    await expect(useCase.execute(removeTdd)).resolves.toEqual({
      ok: false,
      error: "deployed-unreadable",
    });
  });
});

const everyRepoTool = (state: string) =>
  (["claude", "codex"] as const).map((tool) => ({
    tool,
    path: null,
    detected: true,
    skills: [{ name: "tdd", state }],
  }));

describe("RemoveDeployedSkill reporting a removal that landed", () => {
  it("states each of the repository's tools as removed", async () => {
    const { useCase } = buildUseCase({
      afterApmRemove: (copies) =>
        copies.setCopy(removeTdd.target, "tdd", "not-deployed"),
    });

    const result = await confirmedExecute(useCase, removeTdd);

    expect(result.ok ? result.report?.places : null).toEqual(
      everyRepoTool("removed"),
    );
  });
});

describe("RemoveDeployedSkill reporting a failed removal per target", () => {
  it("reports the repo's own copy as gone when the probe finds nothing left", async () => {
    const { useCase } = buildUseCase({
      removed: false,
      afterApmRemove: (copies) =>
        copies.setCopy(removeTdd.target, "tdd", "not-deployed"),
    });

    await expect(confirmedExecute(useCase, removeTdd)).resolves.toEqual({
      ok: false,
      error: "remove-failed",
      report: expect.objectContaining({ places: everyRepoTool("removed") }),
    });
  });

  it("reports a copy still on disk as not removed", async () => {
    const { useCase } = buildUseCase({ removed: false });

    await expect(confirmedExecute(useCase, removeTdd)).resolves.toEqual({
      ok: false,
      error: "remove-failed",
      report: expect.objectContaining({ places: everyRepoTool("not-removed") }),
    });
  });

  it("answers per detected tool, so one tool's copy speaks only for itself", async () => {
    const { useCase } = buildUseCase({
      removed: false,
      detectedTools: ["claude", "codex"],
      afterApmRemove: (copies) =>
        copies.setCopy({ kind: "global" }, "tdd", {
          claude: "not-deployed",
          codex: "diverged",
        }),
    });

    await expect(confirmedExecute(useCase, removeTddGlobally)).resolves.toEqual(
      {
        ok: false,
        error: "remove-failed",
        report: expect.objectContaining({
          places: [
            {
              tool: "claude",
              path: "~/.claude/skills",
              detected: true,
              skills: [{ name: "tdd", state: "removed" }],
            },
            {
              tool: "codex",
              path: "~/.agents/skills",
              detected: true,
              skills: [{ name: "tdd", state: "not-removed" }],
            },
          ],
        }),
      },
    );
  });

  it("keeps the detected tools in the order the confirmation showed them", async () => {
    const { useCase } = buildUseCase({
      removed: false,
      detectedTools: ["codex", "claude"],
    });
    const result = await confirmedExecute(useCase, removeTddGlobally);

    expect(
      result.ok === false
        ? result.report?.places.map((place) => place.tool)
        : null,
    ).toEqual(["codex", "claude"]);
  });

  it("calls a probe that threw not confirmed, never removed", async () => {
    const { useCase } = buildUseCase({ removed: false, probeThrows: true });

    await expect(confirmedExecute(useCase, removeTdd)).resolves.toEqual({
      ok: false,
      error: "remove-failed",
      report: expect.objectContaining({
        places: everyRepoTool("not-confirmed"),
      }),
    });
  });

  it("calls a copy it could not read not confirmed, never removed", async () => {
    for (const state of ["unreadable", "lockfile-malformed"] as const) {
      const { useCase } = buildUseCase({
        removed: false,
        afterApmRemove: (copies) =>
          copies.setCopy(removeTdd.target, "tdd", state),
      });

      const result = await confirmedExecute(useCase, removeTdd);

      expect(result).toMatchObject({ ok: false, error: "remove-failed" });
      expect(
        result.ok
          ? null
          : result.report?.places.find((place) => place.tool === "claude")
              ?.skills,
      ).toEqual([{ name: "tdd", state: "not-confirmed" }]);
    }
  });

  it("reports nothing for a failure that never reached apm", async () => {
    const { useCase, calls } = buildUseCase({
      lookup: { ok: false, reason: "not-deployed" },
    });

    await expect(confirmedExecute(useCase, removeTdd)).resolves.toEqual({
      ok: false,
      error: "not-deployed",
    });
    expect(calls.removes).toEqual([]);
  });

  it("reports nothing when the guard refused before apm ran", async () => {
    const { useCase, calls } = buildUseCase({ deployedState: "unreadable" });

    await expect(confirmedExecute(useCase, removeTdd)).resolves.toEqual({
      ok: false,
      error: "deployed-unreadable",
    });
    expect(calls.removes).toEqual([]);
  });
});

describe("RemoveDeployedSkill removing one skill from many targets", () => {
  const global: DeployTarget = { kind: "global" };
  const repo = (path: string): DeployTarget => ({
    kind: "repo",
    repoPath: path,
  });

  async function confirmed(
    useCase: RemoveDeployedSkill,
    targets: DeployTarget[],
  ) {
    const entries: {
      target: DeployTarget;
      confirmedRemovalReceipt?: string;
    }[] = [];
    for (const target of targets) {
      entries.push({
        target,
        confirmedRemovalReceipt: await receiptFor(useCase, {
          type: "skill",
          name: "tdd",
          target,
        }),
      });
    }
    return entries;
  }

  it("removes the skill from every target in order and reports each one's version", async () => {
    const { useCase, calls } = buildUseCase({
      lookupFor: (target) =>
        target.kind === "repo"
          ? {
              ok: true,
              ref: "github.com/acme/harness/.apm/skills/tdd#v0.9.0",
              version: "v0.9.0",
            }
          : undefined,
    });

    const report = await useCase.executeBatch({
      name: "tdd",
      targets: await confirmed(useCase, [repo("/repo-a"), global]),
    });

    expect(report).toEqual({
      name: "tdd",
      removed: [
        { target: repo("/repo-a"), version: "v0.9.0" },
        { target: global, version: VERSION },
      ],
      refused: [],
      failed: [],
    });
    expect(calls.removes.map((call) => call.target)).toEqual([
      repo("/repo-a"),
      global,
    ]);
  });

  it("keeps going after a target whose removal is already running", async () => {
    const locks = new InFlightLocks();
    void locks.run("/repo-b", () => new Promise<void>(() => undefined));
    const { useCase } = buildUseCase({ locks });

    const report = await useCase.executeBatch({
      name: "tdd",
      targets: await confirmed(useCase, [
        repo("/repo-a"),
        repo("/repo-b"),
        global,
      ]),
    });

    expect(report.removed).toEqual([
      { target: repo("/repo-a"), version: VERSION },
      { target: global, version: VERSION },
    ]);
    expect(report.failed).toEqual([
      { target: repo("/repo-b"), reason: "remove-in-progress" },
    ]);
  });

  it("keeps going after a removal that throws mid-batch", async () => {
    let broken = false;
    const { useCase } = buildUseCase({
      isRegistered: async (path) => {
        if (broken && path === "/repo-b") {
          throw new Error("ENOENT: filesystem read failed");
        }
        return true;
      },
    });
    const targets = await confirmed(useCase, [
      repo("/repo-a"),
      repo("/repo-b"),
      global,
    ]);
    broken = true;

    const report = await useCase.executeBatch({ name: "tdd", targets });

    expect(report.removed).toEqual([
      { target: repo("/repo-a"), version: VERSION },
      { target: global, version: VERSION },
    ]);
    expect(report.failed).toEqual([
      { target: repo("/repo-b"), reason: "remove-failed" },
    ]);
  });

  it("skips a target the caller marked refused instead of attempting it", async () => {
    const { useCase, calls } = buildUseCase();

    const report = await useCase.executeBatch({
      name: "tdd",
      targets: [
        ...(await confirmed(useCase, [repo("/repo-a")])),
        { target: repo("/repo-b"), refused: "repo-not-registered" },
      ],
    });

    expect(calls.removes.map((call) => call.target)).toEqual([repo("/repo-a")]);
    expect(report).toEqual({
      name: "tdd",
      removed: [{ target: repo("/repo-a"), version: VERSION }],
      refused: [{ target: repo("/repo-b"), reason: "repo-not-registered" }],
      failed: [],
    });
  });

  it("keeps every left-alone target on its own row with its own reason", async () => {
    const locks = new InFlightLocks();
    void locks.run("/repo-b", () => new Promise<void>(() => undefined));
    const { useCase } = buildUseCase({
      locks,
      lookupFor: (target) =>
        target.kind === "repo" && target.repoPath === "/repo-a"
          ? { ok: false, reason: "not-deployed" }
          : undefined,
    });

    const report = await useCase.executeBatch({
      name: "tdd",
      targets: [
        ...(await confirmed(useCase, [repo("/repo-a"), repo("/repo-b")])),
        { target: repo("/repo-c"), refused: "preflight-failed" },
      ],
    });

    expect(report.failed).toEqual([
      { target: repo("/repo-a"), reason: "not-deployed" },
      { target: repo("/repo-b"), reason: "remove-in-progress" },
    ]);
    expect(report.refused).toEqual([
      { target: repo("/repo-c"), reason: "preflight-failed" },
    ]);
  });

  it("carries what a failed target's disk probe found onto its own row", async () => {
    const { useCase } = buildUseCase({
      removed: false,
      isRegistered: async (path) => path !== "/repo-b",
    });

    const report = await useCase.executeBatch({
      name: "tdd",
      targets: await confirmed(useCase, [repo("/repo-a"), repo("/repo-b")]),
    });

    expect(report.failed).toStrictEqual([
      {
        target: repo("/repo-a"),
        reason: "remove-failed",
        report: expect.objectContaining({
          places: everyRepoTool("not-removed"),
        }),
      },
      { target: repo("/repo-b"), reason: "repo-not-registered" },
    ]);
  });

  it("removes no target whose receipt is missing or minted for another target", async () => {
    const { useCase, calls } = buildUseCase();
    const [, ownReceipt] = await confirmed(useCase, [
      repo("/repo-a"),
      repo("/repo-b"),
    ]);
    const receipt = ownReceipt?.confirmedRemovalReceipt;

    const report = await useCase.executeBatch({
      name: "tdd",
      targets: [
        { target: repo("/repo-a"), confirmedRemovalReceipt: receipt },
        { target: repo("/repo-b"), confirmedRemovalReceipt: receipt },
        { target: repo("/repo-c") },
      ],
    });

    expect(report.failed).toEqual([
      { target: repo("/repo-a"), reason: "cost-not-acknowledged" },
      { target: repo("/repo-c"), reason: "cost-not-acknowledged" },
    ]);
    expect(report.removed).toEqual([
      { target: repo("/repo-b"), version: VERSION },
    ]);
    expect(calls.removes.map((call) => call.target)).toEqual([repo("/repo-b")]);
  });
});
