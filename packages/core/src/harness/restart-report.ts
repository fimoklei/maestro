import type { PrimitiveRef } from "./harness-primitive";
import type { PullRequestRef } from "./harness-review-port";
import type { HarnessStageRow, StageStatus } from "./harness-stages";
import type { HarnessState } from "./read-harness-state";

export type RestartReport =
  | {
      outcome: "read";
      proposed: (PrimitiveRef & { pullRequest: PullRequestRef })[];
      missing: PrimitiveRef[];
      notProposed: PrimitiveRef[];
    }
  | { outcome: "github-unread" };

export type PullRequestsBefore =
  | { outcome: "read"; known: (PrimitiveRef & { numbers: number[] })[] }
  | { outcome: "github-unread" };

const OPEN: ReadonlySet<StageStatus> = new Set([
  "draft",
  "waiting-for-review",
  "changes-requested",
  "approved-awaiting-merge",
]);

const readsGitHubWhole = (state: HarnessState): boolean =>
  state.stages.review.outcome === "read" && state.stages.review.bound === null;

const rowsOf = (state: HarnessState): HarnessStageRow[] =>
  Object.values(state.stages).flatMap((stage) =>
    stage.outcome === "read" ? stage.rows : [],
  );

const sameRef = (a: { type: string; name: string }, b: PrimitiveRef) =>
  a.type === b.type && a.name === b.name;

const rowsFor = (rows: HarnessStageRow[], ref: PrimitiveRef) =>
  rows.filter((row) => sameRef(row, ref));

export const pullRequestsBefore = (
  selected: readonly PrimitiveRef[],
  state: HarnessState | null,
): PullRequestsBefore => {
  if (state === null || !readsGitHubWhole(state)) {
    return { outcome: "github-unread" };
  }
  const rows = rowsOf(state);
  return {
    outcome: "read",
    known: selected.map(({ type, name }) => ({
      type,
      name,
      numbers: [
        ...new Set(
          rowsFor(rows, { type, name }).flatMap((row) =>
            row.requests.map((each) => each.number),
          ),
        ),
      ],
    })),
  };
};

export const reportFromHarness = (
  selected: readonly PrimitiveRef[],
  before: PullRequestsBefore,
  after: HarnessState,
): RestartReport => {
  if (
    after.freshness.outcome !== "fetched" ||
    !readsGitHubWhole(after) ||
    before.outcome !== "read"
  ) {
    return { outcome: "github-unread" };
  }
  const reviewRows =
    after.stages.review.outcome === "read" ? after.stages.review.rows : [];
  const report: Extract<RestartReport, { outcome: "read" }> = {
    outcome: "read",
    proposed: [],
    missing: [],
    notProposed: [],
  };
  for (const ref of selected) {
    const known = new Set(
      before.known.find((each) => sameRef(each, ref))?.numbers ?? [],
    );
    const now = rowsFor(reviewRows, ref);
    const opened = now
      .filter((row) => OPEN.has(row.status))
      .flatMap((row) => row.requests)
      .find((each) => !each.byOther && !known.has(each.number));
    if (opened !== undefined) {
      report.proposed.push({
        ...ref,
        pullRequest: { number: opened.number, url: opened.url },
      });
    } else if (now.some((row) => row.status === "pull-request-missing")) {
      report.missing.push(ref);
    } else {
      report.notProposed.push(ref);
    }
  }
  return report;
};
