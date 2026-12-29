// What the bulk remove states once the run answers (#424): a removed target is
// a number, a target left behind is a row with its reason. A run with no
// report states no counts — zeroes would read as a clean run.

import type { BulkRemoveReport } from "@maestro/core";
import { HttpError } from "../api/http";
import type { DeployStateNotice } from "../deploy-state/notice-copy";
import { removalNoticeFor } from "../deploy-state/removal-notice-copy";
import {
  type RemoveTargetState,
  targetRemoveState,
} from "../deploy-state/remove-ledger-rows";
import { targetQueryKey } from "../inventory/use-deploy-skill";
import type { Problem } from "../ui/notice";
import type { BulkRemoveCandidate } from "./bulk-remove-targets";
import { bulkRemoveReportHeading } from "./skills-copy";

// Never "nothing was removed": a lost answer does not prove the walk never ran,
// so the honest instruction is to go and look.
const OUTCOME_UNKNOWN =
  "The run's outcome is unrecorded. Check the targets before removing again.";

export type BulkRemoveRunTarget = BulkRemoveCandidate & {
  refusal: DeployStateNotice | null;
};

type BulkRemoveLeftAloneRow = {
  label: string;
  outcome: "refused" | "failed";
  problem: Problem;
};

export type BulkRemoveReportView =
  | {
      kind: "report";
      heading: string;
      // Target labels, in the confirmation's order.
      removed: string[];
      leftAlone: BulkRemoveLeftAloneRow[];
    }
  // The server answered before the walk began, so nothing was removed and the
  // same attempt can simply be made again.
  | { kind: "never-started"; label: string; message: string; detail: string }
  | { kind: "outcome-unknown"; label: string; message: string; detail: string };

// The dialog's title names the skill, so the heading carries only the result.
export function bulkRemoveReportView(input: {
  targets: readonly BulkRemoveRunTarget[];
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
  };
}

const FOUND: Record<RemoveTargetState, string> = {
  "not-removed": " — still there",
  removed: " — gone anyway",
  unknown: "",
};

// In the confirmation's order; a target the caller did not list still gets a
// row under its own key.
function orderedLeftAlone(
  report: BulkRemoveReport,
  targets: readonly BulkRemoveRunTarget[],
): BulkRemoveLeftAloneRow[] {
  const candidates = new Map(
    targets.map((candidate) => [targetQueryKey(candidate.target), candidate]),
  );
  const rows = new Map<string, BulkRemoveLeftAloneRow>();
  const leftAlone = (
    key: string,
    outcome: BulkRemoveLeftAloneRow["outcome"],
    notice: DeployStateNotice,
  ) =>
    rows.set(key, {
      label: candidates.get(key)?.label ?? key,
      outcome,
      problem: { tone: "failed", ...notice },
    });

  for (const row of report.refused) {
    const key = targetQueryKey(row.target);
    const candidate = candidates.get(key);
    leftAlone(
      key,
      "refused",
      candidate?.refusal ??
        removalNoticeFor(row.reason, candidate?.mark ?? null, "unknown"),
    );
  }
  for (const row of report.failed) {
    const key = targetQueryKey(row.target);
    const found =
      row.report === undefined ? "unknown" : targetRemoveState(row.report);
    const notice = removalNoticeFor(
      row.reason,
      candidates.get(key)?.mark ?? null,
      found,
    );
    leftAlone(key, "failed", {
      ...notice,
      label: `${notice.label}${FOUND[found]}`,
    });
  }

  const listed = [...candidates.keys()].filter((key) => rows.has(key));
  const unlisted = [...rows.keys()].filter((key) => !candidates.has(key));
  return [...listed, ...unlisted].map(
    // Every key comes from `rows` itself, filtered by rows.has above.
    (key) => rows.get(key) as BulkRemoveLeftAloneRow,
  );
}
