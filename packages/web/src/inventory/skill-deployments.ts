// The skill detail pane's "deployed to" lens: a per-primitive slice of the
// targets the deployed column rolls up, so the two can't diverge.

import type { ReleaseHead } from "@maestro/core";
import { holdsEdits } from "@maestro/core/reading-order";
import { GLOBAL } from "../deploy-state/deploy-state-copy";
import {
  comparedFact,
  UNFINISHED_REASONS,
} from "../deploy-state/release-head-copy";
import { editedCopyReading } from "../deploy-state/removal-reading";
import type { RemoveDialogTarget } from "../deploy-state/remove-ledger-rows";
import { type SkillMark, skillMark } from "../deploy-state/skill-mark";
import { GLOBAL_ROW_ID, repoRowId } from "../deploy-state/target-readings";
import { unfinishedReading } from "../deploy-state/target-status";
import type { DriftStatus } from "../drift/drift-view-model";
import { type DeploymentTarget, skillReading } from "./deployed-rollup";
import type { DeployTarget } from "./use-deploy-skill";

export type SkillDeployment = {
  label: string;
  // The release the target follows, stated once per row; the recorded pin where
  // the target follows no single release.
  release: string;
  /** The deployed copy's own version, which a removal names. */
  version: string;
  // Never up to date for an un-run check.
  status: DriftStatus;
  /** The deployed copy has Local edits, whatever the mark shows. */
  edited: boolean;
  /** The row's mark: the target's unfinished operation, else Deploy-state's skill mark. */
  mark: SkillMark | null;
  step: string | null;
  /** What an update sends. */
  target: DeployTarget;
  /** What a removal names: a global one lists the folders Global writes. */
  removeTarget: RemoveDialogTarget;
  /** The name Update target's dialog carries. */
  updateName: string;
  /** The Deploy-state row this target is (#1065); null where it names none. */
  rowId: string | null;
  // A newer release changed this skill here, and the target follows one
  // release, so Update target can move it.
  updatable: boolean;
};

// Unreadable/loading is unknown, not "not deployed" — left out.
function deployedTargets(skillName: string, targets: DeploymentTarget[]) {
  return targets.flatMap((target) => {
    const deployed =
      target.deployed.status === "ready"
        ? target.primitives.find((primitive) => primitive.name === skillName)
        : undefined;
    return deployed === undefined ? [] : [{ target, deployed }];
  });
}

// A never-read or unparsable time is the oldest of all.
const readAt = (head: ReleaseHead): number => {
  const at =
    head.comparedAt === null ? Number.NaN : Date.parse(head.comparedAt);
  return Number.isNaN(at) ? Number.NEGATIVE_INFINITY : at;
};

/** The read age of the skill's oldest-read target; null where none was compared. */
export function skillReadAge(
  skillName: string,
  targets: DeploymentTarget[],
  now: Date,
): string | null {
  const heads = deployedTargets(skillName, targets).flatMap(({ target }) =>
    target.releaseHead === undefined ? [] : [target.releaseHead],
  );
  const oldest = heads.reduce<ReleaseHead | null>(
    (stalest, head) =>
      stalest === null || readAt(head) < readAt(stalest) ? head : stalest,
    null,
  );
  return oldest === null ? null : comparedFact(oldest, now);
}

export function skillDeployments(
  skillName: string,
  targets: DeploymentTarget[],
): SkillDeployment[] {
  const rows: SkillDeployment[] = [];

  for (const { target, deployed } of deployedTargets(skillName, targets)) {
    const wire = target.target;
    const status = skillReading(target, skillName);
    const mark = target.pending
      ? {
          ...unfinishedReading(target.pending),
          hint: UNFINISHED_REASONS[target.pending],
        }
      : skillMark(deployed.copy, status);
    rows.push({
      label: target.label,
      release: target.releaseHead?.release ?? deployed.version,
      version: deployed.version,
      status,
      edited: deployed.copy !== undefined && holdsEdits(deployed.copy),
      mark,
      step:
        mark?.step === undefined
          ? null
          : editedCopyReading(mark, target.pinnedPerSkill).step,
      target: wire,
      removeTarget:
        wire.kind === "repo"
          ? { ...wire, name: target.label }
          : { kind: "global", folders: target.folders ?? [] },
      updateName: wire.kind === "repo" ? target.label : GLOBAL,
      rowId: wire.kind === "repo" ? repoRowId(wire.repoPath) : GLOBAL_ROW_ID,
      updatable: target.releaseHead !== undefined && status === "behind",
    });
  }

  return rows;
}
