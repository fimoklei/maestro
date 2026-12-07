// What the bulk remove's confirmation states, grouped by cost (#423): a clean
// target is a number, a costly or untouchable one is a row with its reason.

import type { RemoveDeployedSkillError } from "@maestro/core";
import { REASON } from "../deploy-state/reason-copy";
import { removalReading } from "../deploy-state/removal-reading";
import { keptUnverifiedLabel } from "../deploy-state/remove-edits-notice-copy";
import type {
  RefusalCode,
  RemovePreflightView,
  RemoveRowWarning,
} from "../deploy-state/remove-preflight-view";
import type { SkillMark } from "../deploy-state/skill-mark";
import type { NoticeCopy } from "../ui/notice";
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

type RefusalReading = { reason: string; step: string | null };

type BulkRemoveRefusalRow = RefusalReading & { label: string };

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

type LocalEditsCode = Extract<
  RefusalCode,
  | "deployed-diverged-from-lock"
  | "deployed-diverged-pinned-per-skill"
  | "kept-diverged-from-lock"
>;

const REFUSAL_REASON: Record<Exclude<RefusalCode, LocalEditsCode>, string> = {
  ...REASON,
  "invalid-body": "Malformed request",
};

export function refusalReading(
  code: RefusalCode | RemoveDeployedSkillError,
  mark: SkillMark | null,
): RefusalReading {
  const reading = removalReading(code, mark);
  if (reading !== null) {
    return { reason: reading.word, step: reading.step };
  }
  const reason =
    REFUSAL_REASON[code as Exclude<RefusalCode, LocalEditsCode>] ?? code;
  return { reason, step: null };
}

export function groupedByReading<Row extends RefusalReading>(
  rows: readonly Row[],
): Row[] {
  const steps = [...new Set(rows.map((row) => row.step))];
  const reasons = [...new Set(rows.map((row) => row.reason))];
  return rows
    .map((row, index) => ({ row, index }))
    .sort(
      (a, b) =>
        steps.indexOf(a.row.step) - steps.indexOf(b.row.step) ||
        reasons.indexOf(a.row.reason) - reasons.indexOf(b.row.reason) ||
        a.index - b.index,
    )
    .map(({ row }) => row);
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
        ...refusalReading(entry.preflight.code, entry.mark),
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
    refused: groupedByReading(refused),
    removableCount,
    confirmLabel:
      cost.length === 0
        ? removeFrom
        : `${removeFrom} · ${cost.length} may lose work`,
  };
}
