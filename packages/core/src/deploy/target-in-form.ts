import { fromSystem } from "../filesystem/path-form";
import type { DeployTarget } from "./deploy-ports";

export function targetInForm(
  target: DeployTarget,
  platform: NodeJS.Platform,
): DeployTarget {
  return target.kind === "repo"
    ? { kind: "repo", repoPath: fromSystem(target.repoPath, platform) }
    : target;
}
