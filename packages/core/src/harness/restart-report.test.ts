import { describe, expect, it } from "vitest";
import type { HarnessStageRow, ReviewRequestLink } from "./harness-stages";
import type { HarnessState } from "./read-harness-state";
import { pullRequestsBefore, reportFromHarness } from "./restart-report";

const request = (number: number, author = "fimoklei"): ReviewRequestLink => ({
  number,
  url: `https://github.com/acme/harness/pull/${number}`,
  headBranch: "maestro/any",
  baseBranch: "main",
  author,
  byOther: author !== "fimoklei",
});

const row = (
  stage: HarnessStageRow["stage"],
  name: string,
  status: HarnessStageRow["status"],
  requests: ReviewRequestLink[] = [],
): HarnessStageRow => ({
  stage,
  type: "skill",
  name,
  path: `.apm/skills/${name}`,
  branch: `maestro/${name}`,
  status,
  change: "edit",
  requests,
  reviewers: [],
  comparison: null,
  alsoIn: [],
  concurrentChange: false,
  waitingOn: null,
  localOnly: false,
  remoteTree: null,
  restorable: false,
  onDisk: true,
  ownsBranch: true,
  previousName: null,
  openRequests: requests.map((each) => each.number),
  openByOther: false,
  mergedRequest: null,
});

const harness = (
  rows: { proposal?: HarnessStageRow[]; review?: HarnessStageRow[] },
  over: Partial<HarnessState> = {},
): HarnessState => ({
  origin: "github.com/acme/harness",
  releasedVersion: "v0.5.0",
  defaultBranch: "main",
  releaseState: "released",
  freshness: { outcome: "fetched", lastFetchedAt: "2026-12-02T10:00:00.000Z" },
  cloneSync: "current",
  localHeadCommit: "local-head",
  stages: {
    proposal: { outcome: "read", rows: rows.proposal ?? [], bound: null },
    review: { outcome: "read", rows: rows.review ?? [], bound: null },
    release: { outcome: "read", rows: [], bound: null },
  },
  waiting: [],
  ...over,
});

const skill = (name: string) => ({ type: "skill" as const, name });

const BEFORE = harness({
  proposal: [
    row("pending-proposal", "code-review", "not-yet-proposed"),
    row("pending-proposal", "tdd", "new-local-work", [request(12)]),
    row("pending-proposal", "lint-rules", "not-yet-proposed"),
    row("pending-proposal", "old-deploy", "not-yet-proposed"),
  ],
});

const SELECTED = ["code-review", "tdd", "lint-rules", "old-deploy"].map(skill);

const rebuilt = (
  selected: { type: "skill"; name: string }[],
  before: HarnessState,
  after: HarnessState,
) => reportFromHarness(selected, pullRequestsBefore(selected, before), after);

describe("the Report rebuilt from the Harness after a restart", () => {
  it("counts a row under Pending review with the operator's own new pull request as proposed", () => {
    const after = harness({
      proposal: [
        row("pending-proposal", "lint-rules", "not-yet-proposed"),
        row("pending-proposal", "old-deploy", "not-yet-proposed"),
      ],
      review: [
        row("pending-review", "code-review", "waiting-for-review", [
          request(26),
        ]),
        row("pending-review", "tdd", "waiting-for-review", [request(12)]),
      ],
    });

    expect(rebuilt(SELECTED, BEFORE, after)).toEqual({
      outcome: "read",
      proposed: [
        {
          ...skill("code-review"),
          pullRequest: {
            number: 26,
            url: "https://github.com/acme/harness/pull/26",
          },
        },
      ],
      missing: [],
      notProposed: [skill("tdd"), skill("lint-rules"), skill("old-deploy")],
    });
  });

  it("never counts a pull request someone else opened", () => {
    const after = harness({
      review: [
        row("pending-review", "code-review", "proposed-by-other", [
          request(31, "grace"),
        ]),
      ],
    });

    expect(rebuilt([skill("code-review")], BEFORE, after)).toMatchObject({
      proposed: [],
      notProposed: [skill("code-review")],
    });
  });

  it("groups a pushed branch without a pull request apart", () => {
    const after = harness({
      review: [row("pending-review", "lint-rules", "pull-request-missing")],
    });

    expect(rebuilt(SELECTED, BEFORE, after)).toEqual({
      outcome: "read",
      proposed: [],
      missing: [skill("lint-rules")],
      notProposed: [skill("code-review"), skill("tdd"), skill("old-deploy")],
    });
  });

  it("builds no Report when GitHub could not be read after the restart", () => {
    const unread: HarnessState = {
      ...BEFORE,
      stages: { ...BEFORE.stages, review: { outcome: "unavailable" } },
    };

    expect(rebuilt(SELECTED, BEFORE, unread)).toEqual({
      outcome: "github-unread",
    });
  });

  it("builds no Report when GitHub was read only in part", () => {
    const partial = harness({
      review: [
        row("pending-review", "code-review", "waiting-for-review", [
          request(26),
        ]),
      ],
    });
    partial.stages.review = { outcome: "read", rows: [], bound: 100 };

    expect(rebuilt(SELECTED, BEFORE, partial)).toEqual({
      outcome: "github-unread",
    });
  });

  it("builds no Report from a re-read that could not fetch", () => {
    const stale = harness(
      {
        review: [
          row("pending-review", "code-review", "waiting-for-review", [
            request(26),
          ]),
        ],
      },
      { freshness: { outcome: "offline", lastFetchedAt: null } },
    );

    expect(rebuilt(SELECTED, BEFORE, stale)).toEqual({
      outcome: "github-unread",
    });
  });

  it("builds no Report when the Harness before the run never read GitHub", () => {
    const before: HarnessState = {
      ...BEFORE,
      stages: { ...BEFORE.stages, review: { outcome: "unknown" } },
    };
    const after = harness({
      review: [
        row("pending-review", "code-review", "waiting-for-review", [
          request(26),
        ]),
      ],
    });

    expect(rebuilt(SELECTED, before, after)).toEqual({
      outcome: "github-unread",
    });
  });

  it("keeps every row still under Pending proposal as not proposed", () => {
    expect(rebuilt(SELECTED, BEFORE, BEFORE)).toEqual({
      outcome: "read",
      proposed: [],
      missing: [],
      notProposed: SELECTED,
    });
  });
});
