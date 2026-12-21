import { SKILL_MARK_WORDS, type SkillMark } from "../deploy-state/skill-mark";
import type { SkillDeployment } from "./skill-deployments";
import { bucketRank } from "./skill-status";

const UNFINISHED_RANK = -1;

const markRank = (mark: SkillMark | null): number => {
  if (mark === null) return SKILL_MARK_WORDS.length;
  const rank = SKILL_MARK_WORDS.indexOf(mark.word);
  return rank === -1 ? UNFINISHED_RANK : rank;
};

export const worstFirst = (
  deployments: readonly SkillDeployment[],
): SkillDeployment[] =>
  deployments.toSorted(
    (a, b) =>
      bucketRank(a.bucket) - bucketRank(b.bucket) ||
      markRank(a.mark) - markRank(b.mark),
  );
