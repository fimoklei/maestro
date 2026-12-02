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

const rowsFor = (rows: HarnessStageRow[], ref: PrimitiveRef) =>
  rows.filter((row) => row.type === ref.type && row.name === ref.name);

export const reportFromHarness = (
  selected: readonly PrimitiveRef[],
  before: HarnessState,
  after: HarnessState,
): RestartReport => {
  if (
    after.freshness.outcome !== "fetched" ||
    !readsGitHubWhole(after) ||
    !readsGitHubWhole(before)
  ) {
    return { outcome: "github-unread" };
  }
  const beforeRows = rowsOf(before);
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
      rowsFor(beforeRows, ref).flatMap((row) =>
        row.requests.map((each) => each.number),
      ),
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
