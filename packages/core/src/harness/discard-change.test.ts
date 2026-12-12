import { describe, expect, it } from "vitest";
import { InFlightLocks } from "../deploy/in-flight-locks";
import { DiscardChange } from "./discard-change";
import { harnessDisk } from "./harness-disk.fake";
import { InMemoryHarnessGit, skillRef, treeHash } from "./harness-git.fake";
import type { HarnessStageRow, HarnessStages } from "./harness-stages";
import type { WorktreeAmbiguity } from "./read-harness-state";

const ROOT = "/harness";
const SKILLS = "/harness/.apm/skills";
const STAGING = "/harness/.apm/skills/.maestro-copy-1";
const REMOTE_COMMIT = "commit-remote";
const SEEN = treeHash("remote tdd");

const row = (over: Partial<HarnessStageRow> = {}): HarnessStageRow => ({
  stage: "pending-proposal",
  type: "skill",
  name: "tdd",
  path: ".apm/skills/tdd",
  branch: "maestro/tdd",
  status: "not-yet-proposed",
  change: "edit",
  requests: [],
  reviewers: [],
  comparison: { kind: "default-branch" },
  alsoIn: [],
  concurrentChange: false,
  waitingOn: null,
  localOnly: false,
  remoteTree: SEEN,
  restorable: false,
  onDisk: true,
  ownsBranch: false,
  previousName: null,
  openRequests: [],
  openByOther: false,
  mergedRequest: null,
  ...over,
});

const stagesWith = (rows: HarnessStageRow[]): HarnessStages => ({
  proposal: { outcome: "read", rows },
  review: { outcome: "read", rows: [] },
  release: { outcome: "read", rows: [] },
});

function build(overrides?: {
  root?: string | undefined;
  stages?: HarnessStages | null;
  ambiguity?: WorktreeAmbiguity | null;
  remoteCommit?: string | null;
  atRemote?: Record<string, string> | null;
  write?: "missing" | "failed";
  disk?: Parameters<typeof harnessDisk>[0];
  failMoveInto?: string;
  locks?: InFlightLocks;
}) {
  const git = new InMemoryHarnessGit().settled(
    { tdd: "remote tdd" },
    REMOTE_COMMIT,
  );
  git.working = { tdd: "edited tdd" };
  if (overrides && "atRemote" in overrides) {
    git.commit("newer", overrides.atRemote ?? {}, { parent: REMOTE_COMMIT });
    git.tip = "newer";
    if (overrides.atRemote === null) {
      git.unreadable.add("newer");
    }
  }
  if (overrides && "remoteCommit" in overrides) {
    git.tip = overrides.remoteCommit ?? null;
  }
  git.ambiguity = overrides?.ambiguity ?? null;
  git.writeOutcome = overrides?.write ?? null;
  const moved: [string, string][] = [];
  const removed: string[] = [];
  let failsLeft = overrides?.failMoveInto === undefined ? 0 : 1;
  const discard = new DiscardChange({
    resolveRoot: async () =>
      overrides && "root" in overrides ? overrides.root : ROOT,
    readStages: async () =>
      overrides && "stages" in overrides
        ? (overrides.stages ?? null)
        : stagesWith([row()]),
    fs: harnessDisk(overrides?.disk ?? { entries: [`${SKILLS}/tdd`] }),
    copyFs: {
      createStagingDir: async () => STAGING,
      movePath: async (from, to) => {
        if (to === overrides?.failMoveInto && failsLeft-- > 0) {
          throw new Error("EACCES");
        }
        moved.push([from, to]);
      },
      removePath: async (path) => {
        removed.push(path);
      },
    },
    git,
    locks: overrides?.locks ?? new InFlightLocks(),
  });
  return { discard, moved, removed, written: git.written };
}

describe("DiscardChange", () => {
  it("swaps the folder for its default-branch copy and clears the staging folder", async () => {
    const { discard, moved, removed, written } = build();

    await expect(
      discard.execute(skillRef("tdd"), SEEN, "replaced"),
    ).resolves.toEqual({
      ok: true,
      name: "tdd",
    });

    expect(written).toEqual([
      { type: "skill", name: "tdd", commit: REMOTE_COMMIT, into: STAGING },
    ]);
    expect(moved).toEqual([
      [`${SKILLS}/tdd`, `${STAGING}/discarded`],
      [`${STAGING}/tdd`, `${SKILLS}/tdd`],
    ]);
    expect(removed).toEqual([STAGING]);
  });

  it("puts the edited folder back when the default-branch copy cannot move in", async () => {
    const { discard, moved, removed } = build({
      failMoveInto: `${SKILLS}/tdd`,
    });

    await expect(
      discard.execute(skillRef("tdd"), SEEN, "replaced"),
    ).resolves.toEqual({
      ok: false,
      error: "discard-failed",
    });
    expect(moved).toEqual([
      [`${SKILLS}/tdd`, `${STAGING}/discarded`],
      [`${STAGING}/discarded`, `${SKILLS}/tdd`],
    ]);
    expect(removed).toEqual([STAGING]);
  });

  it.each([
    ["no proposal stage was read", null],
    [
      "the proposal stage is unknown",
      {
        ...stagesWith([]),
        proposal: { outcome: "unknown" },
      } satisfies HarnessStages,
    ],
  ])("answers no-answer when %s", async (_, stages) => {
    const { discard, moved } = build({ stages });

    await expect(
      discard.execute(skillRef("tdd"), SEEN, "replaced"),
    ).resolves.toEqual({
      ok: false,
      error: "no-answer",
    });
    expect(moved).toEqual([]);
  });

  it("refuses a change that is proposed by now", async () => {
    const { discard, moved } = build({
      stages: stagesWith([row({ status: "new-local-work" })]),
    });

    await expect(
      discard.execute(skillRef("tdd"), SEEN, "replaced"),
    ).resolves.toEqual({
      ok: false,
      error: "already-proposed",
    });
    expect(moved).toEqual([]);
  });

  it("refuses a change already pushed, whose only row is under Pending review", async () => {
    const { discard, moved } = build({
      stages: {
        ...stagesWith([]),
        review: {
          outcome: "read",
          rows: [
            row({ stage: "pending-review", status: "waiting-for-review" }),
          ],
        },
      },
    });

    await expect(
      discard.execute(skillRef("tdd"), SEEN, "replaced"),
    ).resolves.toEqual({
      ok: false,
      error: "already-proposed",
    });
    expect(moved).toEqual([]);
  });

  it.each([
    ["no row waits for a proposal", stagesWith([])],
    [
      "the folder is deleted by now",
      stagesWith([row({ status: "not-yet-proposed", change: "deletion" })]),
    ],
  ])("has nothing to discard when %s", async (_, stages) => {
    const { discard, moved } = build({ stages });

    await expect(
      discard.execute(skillRef("tdd"), SEEN, "replaced"),
    ).resolves.toEqual({
      ok: false,
      error: "nothing-to-discard",
    });
    expect(moved).toEqual([]);
  });

  it.each([
    [
      "the row was read against another tree",
      { stages: stagesWith([row({ remoteTree: "tree-newer" })]) },
    ],
    [
      "the default branch moved before the write",
      { atRemote: { tdd: "newer tdd" } },
    ],
    ["the default branch no longer holds the skill", { atRemote: {} }],
  ])("refuses a stale confirmation when %s", async (_, overrides) => {
    const { discard, moved, written } = build(overrides);

    await expect(
      discard.execute(skillRef("tdd"), SEEN, "replaced"),
    ).resolves.toEqual({
      ok: false,
      error: "confirmation-stale",
    });
    expect(moved).toEqual([]);
    expect(written).toEqual([]);
  });

  it.each([
    ["an unreadable default branch", { remoteCommit: null }],
    ["an unreadable skill listing", { atRemote: null }],
  ])("answers no-answer on %s", async (_, overrides) => {
    const { discard, moved } = build(overrides);

    await expect(
      discard.execute(skillRef("tdd"), SEEN, "replaced"),
    ).resolves.toEqual({
      ok: false,
      error: "no-answer",
    });
    expect(moved).toEqual([]);
  });

  it("refuses an ambiguous working tree before reading anything else", async () => {
    const { discard, moved } = build({ ambiguity: "merge-in-progress" });

    await expect(
      discard.execute(skillRef("tdd"), SEEN, "replaced"),
    ).resolves.toEqual({
      ok: false,
      error: "merge-in-progress",
    });
    expect(moved).toEqual([]);
  });

  it("refuses a skill folder that is a link", async () => {
    const { discard, moved } = build({
      disk: { links: { [`${SKILLS}/tdd`]: "/elsewhere/tdd" } },
    });

    await expect(
      discard.execute(skillRef("tdd"), SEEN, "replaced"),
    ).resolves.toEqual({
      ok: false,
      error: "destination-unsafe",
    });
    expect(moved).toEqual([]);
  });

  it("refuses a skill whose skills folder cannot be read", async () => {
    const { discard, moved } = build({
      disk: { entries: [`${SKILLS}/tdd`], unreadable: [SKILLS] },
    });

    await expect(
      discard.execute(skillRef("tdd"), SEEN, "replaced"),
    ).resolves.toEqual({
      ok: false,
      error: "destination-unreadable",
    });
    expect(moved).toEqual([]);
  });

  it("refuses a linked prompt the listing reads as deleted", async () => {
    const prompt = { type: "prompt", name: "pr-review" } as const;
    const file = "/harness/.maestro/prompts/pr-review.md";
    const { discard, moved } = build({
      stages: stagesWith([
        row({
          ...prompt,
          path: ".maestro/prompts/pr-review.md",
          change: "deletion",
        }),
      ]),
      disk: { links: { [file]: "/elsewhere/pr-review.md" } },
    });

    await expect(discard.execute(prompt, SEEN, "replaced")).resolves.toEqual({
      ok: false,
      error: "destination-unsafe",
    });
    expect(moved).toEqual([]);
  });

  it("refuses a stale confirmation once the folder is gone from disk, as the effect changed", async () => {
    const { discard, moved, written } = build({ disk: { entries: [] } });

    await expect(
      discard.execute(skillRef("tdd"), SEEN, "replaced"),
    ).resolves.toEqual({
      ok: false,
      error: "confirmation-stale",
    });
    expect(moved).toEqual([]);
    expect(written).toEqual([]);
  });

  it("fails without moving anything when the copy cannot be written", async () => {
    const { discard, moved, removed } = build({ write: "failed" });

    await expect(
      discard.execute(skillRef("tdd"), SEEN, "replaced"),
    ).resolves.toEqual({
      ok: false,
      error: "discard-failed",
    });
    expect(moved).toEqual([]);
    expect(removed).toEqual([STAGING]);
  });

  it("rejects a name that is not a skill slug before resolving the Harness", async () => {
    const { discard } = build({ root: undefined });

    await expect(
      discard.execute(skillRef("../x"), SEEN, "replaced"),
    ).resolves.toEqual({
      ok: false,
      error: "invalid-skill",
    });
  });

  it("answers not-configured without a Harness", async () => {
    const { discard } = build({ root: undefined });

    await expect(
      discard.execute(skillRef("tdd"), SEEN, "replaced"),
    ).resolves.toEqual({
      ok: false,
      error: "not-configured",
    });
  });

  it("refuses while another Harness write holds the lock", async () => {
    const locks = new InFlightLocks();
    let release = () => {};
    const holding = locks.run(
      ROOT,
      () =>
        new Promise<void>((resolve) => {
          release = resolve;
        }),
    );
    const { discard } = build({ locks });

    await expect(
      discard.execute(skillRef("tdd"), SEEN, "replaced"),
    ).resolves.toEqual({
      ok: false,
      error: "discard-in-progress",
    });
    release();
    await holding;
  });
});

describe("DiscardChange check", () => {
  it("returns replaced for an edit the next release and the clone both hold", async () => {
    const { discard } = build();

    await expect(discard.check(skillRef("tdd"))).resolves.toEqual({
      ok: true,
      effect: "replaced",
    });
  });

  it("has nothing to discard once the folder is gone from the clone", async () => {
    const { discard } = build({ disk: { entries: [] } });

    await expect(discard.check(skillRef("tdd"))).resolves.toEqual({
      ok: false,
      error: "nothing-to-discard",
    });
  });

  it("has nothing to discard once the next release no longer holds the skill", async () => {
    const { discard } = build({ atRemote: {} });

    await expect(discard.check(skillRef("tdd"))).resolves.toEqual({
      ok: false,
      error: "nothing-to-discard",
    });
  });

  it("answers no-answer when the next release cannot be read", async () => {
    const { discard } = build({ remoteCommit: null });

    await expect(discard.check(skillRef("tdd"))).resolves.toEqual({
      ok: false,
      error: "no-answer",
    });
  });

  it("refuses a change that is proposed by now", async () => {
    const { discard } = build({
      stages: stagesWith([row({ status: "new-local-work" })]),
    });

    await expect(discard.check(skillRef("tdd"))).resolves.toEqual({
      ok: false,
      error: "already-proposed",
    });
  });
});
