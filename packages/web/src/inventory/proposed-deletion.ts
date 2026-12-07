import type {
  HarnessPrimitiveType,
  HarnessStage,
  HarnessStageRow,
  HarnessState,
  StageStatus,
} from "@maestro/core";

export type ProposedDeletionStage = Extract<
  HarnessStage,
  "pending-proposal" | "pending-review"
>;

const UNMERGED_STAGES_IN_ORDER = [
  ["proposal", "pending-proposal"],
  ["review", "pending-review"],
] as const satisfies readonly (readonly [
  keyof HarnessState["stages"],
  ProposedDeletionStage,
])[];

const STILL_PROPOSED: Record<StageStatus, boolean> = {
  "not-yet-proposed": true,
  "new-local-work": true,
  draft: true,
  "waiting-for-review": true,
  "changes-requested": true,
  "approved-awaiting-merge": true,
  "multiple-pull-requests": true,
  "proposed-by-other": true,
  "pull-request-missing": false,
  "proposal-merged": false,
  "proposal-closed": false,
  "not-yet-released": false,
};

const isProposedDeletion = (
  row: HarnessStageRow,
  type: HarnessPrimitiveType,
): boolean =>
  row.type === type && row.change === "deletion" && STILL_PROPOSED[row.status];

export function proposedDeletions(
  state: HarnessState | undefined,
  type: HarnessPrimitiveType,
): ReadonlyMap<string, ProposedDeletionStage> {
  const latestStageByName = new Map<string, ProposedDeletionStage>();
  for (const [key, stage] of UNMERGED_STAGES_IN_ORDER) {
    const read = state?.stages?.[key];
    if (read?.outcome !== "read") continue;
    for (const row of read.rows) {
      if (isProposedDeletion(row, type)) {
        latestStageByName.set(row.name, stage);
      }
    }
  }
  return latestStageByName;
}
