// What the bulk remove's confirmation states, grouped by cost (#423): a clean
// target is a number, a costly or untouchable one is a row with its reason.

import { keptUnverifiedLabel } from "../deploy-state/remove-edits-notice-copy";
import type {
  RemovePreflightView,
  RemoveRowWarning,
} from "../deploy-state/remove-preflight-view";
import type { SkillMark } from "../deploy-state/skill-mark";
import type { NoticeCopy, Problem } from "../ui/notice";
import { plainText } from "../ui/phrase";
import {
  checkingTargetsLine,
  removeFromCountLabel,
  targetsWithoutLocalEditsNotice,
} from "./skills-copy";

export type BulkRemoveCheckedTarget = {
  label: string;
  version: string;
  mark: SkillMark | null;
  preflight: RemovePreflightView;
};

type BulkRemoveCostRow = {
  label: string;
  // Only here is "which version am I destroying" a real question.
  version: string;
  reason: string;
};

type BulkRemoveRefusalRow = { label: string; problem: Problem };

export type BulkRemoveDialogView =
  // Answered-of-total rather than a spinner: a slow check reads as progress.
  | { kind: "checking"; line: string }
  | {
      kind: "grouped";
      // Null when nothing is clean: an empty block is absent.
      clean: NoticeCopy | null;
      cost: BulkRemoveCostRow[];
      refused: BulkRemoveRefusalRow[];
      // Refused targets are skipped, so the control names only what it walks.
      removableCount: number;
      confirmLabel: string;
    };

const COST_REASON: Record<Exclude<RemoveRowWarning, "none">, string> = {
  "cannot-verify": "Nothing recorded. May lose work.",
  "check-failed": "Check didn't run",
};

// Most certain loss first: a copy the check looked at outranks a sibling tool
// nobody could check.
const COST_ORDER: Exclude<RemoveRowWarning, "none">[] = [
  "cannot-verify",
  "check-failed",
];

function groupedByProblem(
  rows: readonly BulkRemoveRefusalRow[],
): BulkRemoveRefusalRow[] {
  const groups = new Map<string, BulkRemoveRefusalRow[]>();
  for (const row of rows) {
    const key = JSON.stringify([
      row.problem.label,
      plainText(row.problem.message),
    ]);
    groups.set(key, [...(groups.get(key) ?? []), row]);
  }
  return [...groups.values()].flat();
}

// What this target costs, or null when the check found nothing to lose. A
// target nobody could check is a cost, never a clean copy.
function costOf(preflight: RemovePreflightView): string | null {
  if (preflight.kind !== "offered") {
    return null;
  }
  const check = preflight.check;
  const perFolder =
    check.kind === "per-folder"
      ? check.folders.map((folder) => folder.warning)
      : [];
  const warnings: RemoveRowWarning[] =
    check.kind === "per-folder"
      ? // An answer that named no folder measured nothing: an empty list is no claim.
        perFolder.length === 0
        ? ["check-failed"]
        : perFolder
      : check.kind === "repo"
        ? [check.warning]
        : [check.warning === "checking" ? "none" : "check-failed"];

  const worst = COST_ORDER.find((warning) => warnings.includes(warning));
  if (worst !== undefined) {
    return COST_REASON[worst];
  }
  const kept = preflight.keptUnverified ?? [];
  return kept.length === 0 ? null : keptUnverifiedLabel(kept.length);
}

function isAnswered(preflight: RemovePreflightView): boolean {
  return (
    preflight.kind !== "offered" ||
    preflight.check.kind !== "unanswered" ||
    preflight.check.warning !== "checking"
  );
}

export function bulkRemoveDialogView(
  targets: BulkRemoveCheckedTarget[],
): BulkRemoveDialogView {
  const answeredCount = targets.filter((entry) =>
    isAnswered(entry.preflight),
  ).length;
  if (answeredCount < targets.length) {
    return {
      kind: "checking",
      line: checkingTargetsLine(targets.length, answeredCount),
    };
  }

  const cost: BulkRemoveCostRow[] = [];
  const refused: BulkRemoveRefusalRow[] = [];
  let cleanCount = 0;

  for (const entry of targets) {
    if (entry.preflight.kind === "refused") {
      refused.push({
        label: entry.label,
        problem: { tone: "failed", ...entry.preflight.notice },
      });
      continue;
    }
    const reason = costOf(entry.preflight);
    if (reason === null) {
      cleanCount += 1;
      continue;
    }
    cost.push({ label: entry.label, version: entry.version, reason });
  }

  const removableCount = targets.length - refused.length;
  const removeFrom = removeFromCountLabel(removableCount);
  return {
    kind: "grouped",
    clean: cleanCount === 0 ? null : targetsWithoutLocalEditsNotice(cleanCount),
    cost,
    refused: groupedByProblem(refused),
    removableCount,
    confirmLabel:
      cost.length === 0
        ? removeFrom
        : `${removeFrom} · ${cost.length} may lose work`,
  };
}
