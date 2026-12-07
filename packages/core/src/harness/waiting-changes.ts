import type { HarnessPrimitiveType } from "./harness-primitive";
import type {
  HarnessChange,
  HarnessStageRow,
  HarnessStages,
  StageStatus,
} from "./harness-stages";

export type WaitingChange = {
  type: HarnessPrimitiveType;
  name: string;
} & (
  | {
      stage: "pending-release";
      change: Exclude<HarnessChange, "addition">;
      renamedTo: string | null;
    }
  | {
      stage: "pending-proposal" | "pending-review";
      change: "deletion";
      renamedTo: null;
    }
);

const PULL_REQUEST_OPEN: Record<StageStatus, boolean> = {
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
  "not-yet-released": true,
};

const rowsOf = (read: HarnessStages[keyof HarnessStages]) =>
  read.outcome === "read" ? read.rows : [];

const waitingOf = (row: HarnessStageRow): WaitingChange | null => {
  const { type, change, stage } = row;
  if (type === "categories" || change === "addition") return null;
  if (stage === "pending-release") {
    const previousName = change === "rename" ? row.previousName : null;
    return previousName === null
      ? { type, name: row.name, stage, change, renamedTo: null }
      : { type, name: previousName, stage, change, renamedTo: row.name };
  }
  return change === "deletion" && PULL_REQUEST_OPEN[row.status]
    ? { type, name: row.name, stage, change, renamedTo: null }
    : null;
};

export const waitingChanges = (stages: HarnessStages): WaitingChange[] => {
  const latestByItem = new Map<string, WaitingChange>();
  for (const row of [
    ...rowsOf(stages.proposal),
    ...rowsOf(stages.review),
    ...rowsOf(stages.release),
  ]) {
    const waiting = waitingOf(row);
    if (waiting !== null) {
      latestByItem.set(`${waiting.type}:${waiting.name}`, waiting);
    }
  }
  return [...latestByItem.values()];
};
