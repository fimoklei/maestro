import type { QueryClient } from "@tanstack/react-query";
import { DEPLOY_STATE_KEY } from "../deploy-state/use-deploy-state";

// Mirrors core's DeployTarget: a repo carries a path; global carries none.
export type DeployTarget =
  { kind: "repo"; repoPath: string } | { kind: "global" };

export const sameTarget = (a: DeployTarget | undefined, b: DeployTarget) =>
  a !== undefined &&
  a.kind === b.kind &&
  (a.kind === "global" || (b.kind === "repo" && a.repoPath === b.repoPath));

// One owner for the target half of every per-target query key — a second
// spelling would leave one panel stale after the other refetched.
export function targetQueryKey(target: DeployTarget): string {
  return target.kind === "repo" ? target.repoPath : "global";
}

// Every write to a target refetches both: drift is a separate query, or a badge
// outlives the change that made it wrong (#48).
export function invalidateTarget(
  queryClient: QueryClient,
  target: DeployTarget,
): void {
  const key = targetQueryKey(target);
  queryClient.invalidateQueries({ queryKey: [...DEPLOY_STATE_KEY, key] });
  queryClient.invalidateQueries({ queryKey: ["drift", key] });
}
