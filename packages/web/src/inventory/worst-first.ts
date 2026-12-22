import { skillMarkRank } from "../deploy-state/skill-mark";
import type { SkillDeployment } from "./skill-deployments";
import { bucketRank } from "./skill-status";

export const worstFirst = (
  deployments: readonly SkillDeployment[],
): SkillDeployment[] =>
  deployments.toSorted(
    (a, b) =>
      bucketRank(a.bucket) - bucketRank(b.bucket) ||
      skillMarkRank(a.mark) - skillMarkRank(b.mark),
  );
