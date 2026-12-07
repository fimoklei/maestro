// What the bulk remove states once the run answers (#424): a removed target is
// a number, a target left behind is a row with its reason. A run with no
// report states no counts — zeroes would read as a clean run.

import type { BulkRemoveReport, WriteReport } from "@maestro/core";
import { HttpError } from "../api/http";
import { targetRemoveState } from "../deploy-state/remove-ledger-rows";
import { targetQueryKey } from "../inventory/use-deploy-skill";
import { localChangesNote, refusalReason } from "./bulk-remove-dialog-view";
import type { BulkRemoveCandidate } from "./bulk-remove-targets";
import { bulkRemoveReportHeading } from "./skills-copy";

// Never "nothing was removed": a lost answer does not prove the walk never ran,
// so the honest instruction is to go and look.
const OUTCOME_UNKNOWN =
  "The run's outcome is unrecorded. Check the targets before removing again.";

// Which class left this target behind. Both words appear on the row: a reason
// alone does not say whether the run refused to try or tried and failed.
type BulkRemoveLeftAloneRow = {
  label: string;
  outcome: "refused" | "failed";
  reason: string;
};

export type BulkRemoveReportView =
  | {
      kind: "report";
      heading: string;
      // Target labels, in the confirmation's order.
      removed: string[];
      leftAlone: BulkRemoveLeftAloneRow[];
      // The way out for each left-alone group, where one exists.
      refusedNote: string | null;
      failedNote: string | null;
    }
  // The server answered before the walk began, so nothing was removed and the
  // same attempt can simply be made again.
  | { kind: "never-started"; label: string; message: string; detail: string }
  | { kind: "outcome-unknown"; label: string; message: string; detail: string };

// The dialog's title names the skill, so the heading carries only the result.
export function bulkRemoveReportView(input: {
  targets: readonly BulkRemoveCandidate[];
  report?: BulkRemoveReport;
  error?: unknown;
}): BulkRemoveReportView | null {
  if (input.error !== undefined && input.error !== null) {
    // Only a refusal the server made before walking anything proves nothing
    // was touched. A server that broke may have broken part-way through.
    return input.error instanceof HttpError && input.error.status < 500
      ? {
          kind: "never-started",
          label: "Run not started",
          message: "Nothing was removed anywhere. Confirm the removal again.",
          detail: "The Maestro server refused the request.",
        }
      : {
          kind: "outcome-unknown",
          label: "Outcome unknown",
          message: OUTCOME_UNKNOWN,
          detail: "The Maestro server didn't respond.",
        };
  }
  const report = input.report;
  if (report === undefined) {
    return null;
  }

  const leftAlone = orderedLeftAlone(report, input.targets);
  const total =
    report.removed.length + report.refused.length + report.failed.length;
  const labels = new Map(
    input.targets.map((candidate) => [
      targetQueryKey(candidate.target),
      candidate.label,
    ]),
  );

  return {
    kind: "report",
    heading: bulkRemoveReportHeading(report.removed.length, total),
    // The server walks in the order it was sent: the confirmation's.
    removed: report.removed.map((row) => {
      const key = targetQueryKey(row.target);
      return labels.get(key) ?? key;
    }),
    leftAlone,
    refusedNote: localChangesNote(report.refused.map((row) => row.reason)),
    failedNote: localChangesNote(report.failed.map((row) => row.reason)),
  };
}

// What the server's probe of the disk found after apm failed, appended to the
// reason. Silence where the probe proved nothing.
function probed(report: WriteReport | undefined): string {
  if (report === undefined) {
    return "";
  }
  // apm removes for every tool at once, so one tool still holding a copy
  // leaves the whole target uncleared.
  const state = targetRemoveState(report);
  if (state === "not-removed") {
    return " — still there";
  }
  return state === "removed" ? " — gone anyway" : "";
}

// In the confirmation's order; a target the caller did not list still gets a
// row under its own key.
function orderedLeftAlone(
  report: BulkRemoveReport,
  targets: readonly BulkRemoveCandidate[],
): BulkRemoveLeftAloneRow[] {
  const candidates = new Map(
    targets.map((candidate) => [targetQueryKey(candidate.target), candidate]),
  );
  const rows = new Map<string, BulkRemoveLeftAloneRow>();
  const leftAlone = (
    key: string,
    outcome: BulkRemoveLeftAloneRow["outcome"],
    code: string,
    suffix: string,
  ): BulkRemoveLeftAloneRow => {
    const candidate = candidates.get(key);
    return {
      label: candidate?.label ?? key,
      outcome,
      reason: `${refusalReason(code, candidate?.mark ?? null)}${suffix}`,
    };
  };

  for (const row of report.refused) {
    const key = targetQueryKey(row.target);
    rows.set(key, leftAlone(key, "refused", row.reason, ""));
  }
  for (const row of report.failed) {
    const key = targetQueryKey(row.target);
    rows.set(key, leftAlone(key, "failed", row.reason, probed(row.report)));
  }

  const listed = [...candidates.keys()].filter((key) => rows.has(key));
  const unlisted = [...rows.keys()].filter((key) => !candidates.has(key));
  return [...listed, ...unlisted].map(
    // Every key comes from `rows` itself, filtered by rows.has above.
    (key) => rows.get(key) as BulkRemoveLeftAloneRow,
  );
}
