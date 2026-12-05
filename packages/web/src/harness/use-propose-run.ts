import type {
  BatchItemOutcome,
  BatchReport,
  BatchRequest,
  PrimitiveRef,
  RestartReport,
  RunningProposeRun,
  RunProgress,
} from "@maestro/core";
import {
  queryOptions,
  skipToken,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { HttpError, requestJson } from "../api/http";
import { ACTIONS } from "../ui/busy-copy";
import type { NoticeContent } from "../ui/notice";
import {
  gitHubUnreadAfterRestartNotice,
  NO_REPORT,
  progressReadFailedNotice,
  proposeBatchNotice,
} from "./propose-batch-copy";
import { harnessStateQuery } from "./use-harness";

const PROGRESS_POLL_MS = 1000;
const PROGRESS_READ_TIMEOUT_MS = 5000;
const FAILED_READ_POLL_MS = 2000;
const FAILED_READ_GRACE_MS = 30_000;

export type ProposeRunEnd =
  | { kind: "ran"; report: BatchReport }
  | {
      kind: "restarted";
      report: Extract<RestartReport, { outcome: "read" }>;
    };

export type ProposeRunPhase =
  | { phase: "running"; outcomes: readonly BatchItemOutcome[] }
  | { phase: "report"; end: ProposeRunEnd }
  | { phase: "failed"; failure: NoticeContent };

type RunRead =
  | { kind: "progress"; progress: RunProgress }
  | { kind: "restarted"; report: RestartReport };

async function readRunProgress(
  runId: string,
  signal: AbortSignal,
): Promise<RunProgress> {
  const timeout = new AbortController();
  const timer = setTimeout(() => timeout.abort(), PROGRESS_READ_TIMEOUT_MS);
  signal.addEventListener("abort", () => timeout.abort());
  try {
    return await requestJson<RunProgress>(
      `/api/harness/promote/batch/${runId}`,
      { signal: timeout.signal },
    );
  } finally {
    clearTimeout(timer);
  }
}

const refOf = ({ type, name }: PrimitiveRef): PrimitiveRef => ({ type, name });

async function readRun(
  run: RunningProposeRun,
  signal: AbortSignal,
): Promise<RunRead> {
  try {
    return {
      kind: "progress",
      progress: await readRunProgress(run.runId, signal),
    };
  } catch (error) {
    if (!(error instanceof HttpError && error.status === 404)) throw error;
    const report = await requestJson<RestartReport>(
      "/api/harness/promote/batch/restart-report",
      {
        method: "POST",
        body: JSON.stringify({
          items: run.progress.items.map(refOf),
          before: run.progress.before,
        }),
        signal,
      },
    );
    return { kind: "restarted", report };
  }
}

const hasEnded = (read: RunRead | undefined) =>
  read !== undefined &&
  (read.kind === "restarted" || read.progress.end !== null);

type FollowedRun = { run: RunningProposeRun; since: number };

const pollAfter = (
  state: { status: string; data: RunRead | undefined; dataUpdatedAt: number },
  since: number,
): number | false => {
  if (hasEnded(state.data)) return false;
  if (state.status !== "error") return PROGRESS_POLL_MS;
  const lastAnswer = Math.max(state.dataUpdatedAt, since);
  return Date.now() - lastAnswer < FAILED_READ_GRACE_MS
    ? FAILED_READ_POLL_MS
    : false;
};

const proposeRunQuery = (followed: FollowedRun | null) => {
  const run = followed?.run ?? null;
  return queryOptions({
    queryKey: ["harness", "propose-run", run?.runId ?? null] as const,
    queryFn: run === null ? skipToken : ({ signal }) => readRun(run, signal),
    staleTime: 0,
    gcTime: 0,
    refetchInterval: (query) =>
      followed === null ? false : pollAfter(query.state, followed.since),
    refetchIntervalInBackground: true,
  });
};

const startRun = async (items: BatchRequest[]) =>
  await requestJson<RunningProposeRun>("/api/harness/promote/batch", {
    method: "POST",
    body: JSON.stringify({ items }),
  });

function phaseOf(read: RunRead | undefined, run: RunningProposeRun) {
  if (read?.kind === "restarted") {
    return read.report.outcome === "read"
      ? ({
          phase: "report",
          end: { kind: "restarted", report: read.report },
        } as const)
      : ({ phase: "failed", failure: gitHubUnreadAfterRestartNotice } as const);
  }
  const progress = read?.progress ?? run.progress;
  if (progress.end === null) {
    return { phase: "running", outcomes: progress.outcomes } as const;
  }
  return progress.end.outcome === "reported"
    ? ({
        phase: "report",
        end: { kind: "ran", report: progress.end.report },
      } as const)
    : ({ phase: "failed", failure: NO_REPORT } as const);
}

export function useProposeRun(report: (write: string) => void) {
  const queryClient = useQueryClient();
  const [attached, setAttached] = useState<FollowedRun | null>(null);
  const start = useMutation({ mutationFn: startRun });
  const followed: FollowedRun | null =
    attached ??
    (start.data === undefined
      ? null
      : { run: start.data, since: start.submittedAt });
  const run = followed?.run ?? null;
  const read = useQuery(proposeRunQuery(followed));

  const phase: ProposeRunPhase | null = start.isError
    ? {
        phase: "failed",
        failure: proposeBatchNotice(start.error) ?? NO_REPORT,
      }
    : run === null
      ? start.isPending
        ? { phase: "running", outcomes: [] }
        : null
      : read.isError
        ? { phase: "failed", failure: progressReadFailedNotice }
        : phaseOf(read.data, run);

  const endedAs =
    phase === null || phase.phase === "running" ? null : phase.phase;
  useEffect(() => {
    if (endedAs === null) return;
    report("");
    void queryClient.invalidateQueries({
      queryKey: harnessStateQuery.queryKey,
    });
  }, [endedAs, report, queryClient]);

  return {
    phase,
    start: (items: BatchRequest[]) => {
      report(ACTIONS.propose.busy);
      start.mutate(items);
    },
    follow: (running: RunningProposeRun) => {
      report(ACTIONS.propose.busy);
      setAttached({ run: running, since: Date.now() });
    },
    reset: () => {
      setAttached(null);
      start.reset();
    },
  };
}

export function useRunningProposeRun() {
  return useQuery({
    queryKey: ["harness", "running-propose-run"] as const,
    queryFn: async ({ signal }) =>
      (
        await requestJson<{ running: RunningProposeRun | null }>(
          "/api/harness/promote/batch",
          { signal },
        )
      ).running,
    staleTime: Number.POSITIVE_INFINITY,
    gcTime: 0,
  });
}
