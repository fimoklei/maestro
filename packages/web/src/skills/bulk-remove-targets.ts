import { SKILL_MARK_WORDS, type SkillMark } from "../deploy-state/skill-mark";
import type { DeploymentTarget } from "../inventory/deployed-rollup";
import { skillDeployments } from "../inventory/skill-deployments";
import {
  type DeployTarget,
  targetQueryKey,
} from "../inventory/use-deploy-skill";

export type BulkRemoveCandidate = {
  target: DeployTarget;
  label: string;
  version: string;
  mark: SkillMark | null;
};

const GLOBAL_LABEL = "Global";

const markRank = (mark: SkillMark | null): number => {
  const rank = mark === null ? -1 : SKILL_MARK_WORDS.indexOf(mark.word);
  return rank === -1 ? SKILL_MARK_WORDS.length : rank;
};

const worseMark = (
  held: SkillMark | null,
  next: SkillMark | null,
): SkillMark | null => (markRank(next) < markRank(held) ? next : held);

export function bulkRemoveTargets(
  skillName: string,
  targets: DeploymentTarget[],
): BulkRemoveCandidate[] {
  const byTarget = new Map<string, BulkRemoveCandidate>();
  for (const deployment of skillDeployments(skillName, targets)) {
    const key = targetQueryKey(deployment.target);
    const folded = byTarget.get(key);
    if (folded !== undefined) {
      folded.mark = worseMark(folded.mark, deployment.mark);
      continue;
    }
    byTarget.set(key, {
      target: deployment.target,
      label:
        deployment.target.kind === "global" ? GLOBAL_LABEL : deployment.label,
      version: deployment.version,
      mark: deployment.mark,
    });
  }
  return [...byTarget.values()];
}
