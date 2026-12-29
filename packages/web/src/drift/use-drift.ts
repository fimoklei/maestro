import type { ReadDriftEntry, ReleaseHead } from "@maestro/core";
import { type QueryClient, useQuery } from "@tanstack/react-query";
import { requestJson } from "../api/http";
import { DEPLOY_STATE_KEY } from "../deploy-state/use-deploy-state";

export type DriftResponse =
  | { behind: ReadDriftEntry[] }
  | { ok: false; reason?: "unverified" | "timed-out" };

const FIVE_MINUTES = 5 * 60 * 1000;

/** Every drift check, global and per repository. */
export const DRIFT_KEY = ["drift"] as const;

async function rereadTarget(client: QueryClient, target: string) {
  const queryKey = [...DEPLOY_STATE_KEY, target];
  const lastRead = () =>
    client.getQueryState<{ releaseHead?: ReleaseHead }>(queryKey);
  const finishRunningFirstRead = async () => {
    const current = lastRead();
    if (current?.fetchStatus === "fetching" && current.data === undefined) {
      await client.invalidateQueries({ queryKey });
    }
  };
  await finishRunningFirstRead();
  if (lastRead()?.data?.releaseHead !== undefined) {
    await client.invalidateQueries({ queryKey });
  }
}

async function checkTarget(client: QueryClient, target: string, url: string) {
  const answer = await requestJson<DriftResponse>(url);
  const checkRan = "behind" in answer;
  if (checkRan) {
    await rereadTarget(client, target);
  }
  return answer;
}

// Shared by single- and multi-repo readers: a diverging key re-runs the check.
export function driftQueryOptions(repo: string) {
  return {
    queryKey: [...DRIFT_KEY, repo] as const,
    queryFn: ({ client }: { client: QueryClient }) =>
      checkTarget(client, repo, `/api/drift?repo=${encodeURIComponent(repo)}`),
    staleTime: FIVE_MINUTES,
  };
}

export function useDrift(repo: string, enabled = true) {
  return useQuery({ ...driftQueryOptions(repo), enabled });
}

export function useGlobalDrift(enabled = true) {
  return useQuery({
    queryKey: [...DRIFT_KEY, "global"],
    queryFn: ({ client }) => checkTarget(client, "global", "/api/drift/global"),
    staleTime: FIVE_MINUTES,
    enabled,
  });
}
