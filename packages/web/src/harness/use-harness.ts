// Two reads: a plain one that paints the local picture at once, and a refresh
// that reaches the remote and replaces it.

import type {
  BatchReport,
  BatchRequest,
  HarnessChange,
  HarnessPrimitiveType,
  HarnessStageRow,
  HarnessState,
  ImportPromptCheck,
  ImportPromptsAnswer,
  ImportSkillsInput,
  PrimitiveDeletionCheck,
  PrimitiveRef,
  PromptEdit,
  PromptImportDraft,
  ReleaseBlock,
  ReleasePlan,
  RunProgress,
  SemverStep,
  SkillFolderOutcome,
  SkillFolderScan,
} from "@maestro/core";
import type { PromptFile } from "@maestro/core/prompt-file";
import {
  type RestartReport,
  reportFromHarness,
} from "@maestro/core/restart-report";
import {
  queryOptions,
  useMutation,
  useQueries,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { useRef, useState } from "react";
import { HttpError, requestJson } from "../api/http";
import {
  fetchInventoryPrimitives,
  INVENTORY_KEY,
} from "../inventory/use-inventory";

// Every Harness read shares this prefix, so a re-point drops them together.
export const HARNESS_QUERIES = ["harness"] as const;
const HARNESS_KEY = ["harness", "state"] as const;
const RELEASE_PLAN_KEY = ["harness", "release-plan"] as const;
export const DELETION_CHECK_KEY = ["harness", "deletion-check"] as const;

// Gated for callers without a connected Harness yet — the endpoint 409s until
// one is set, and the sidebar reads it on every screen.
export function useHarness({ enabled = true }: { enabled?: boolean } = {}) {
  return useQuery({
    queryKey: HARNESS_KEY,
    queryFn: () => requestJson<HarnessState>("/api/harness"),
    enabled,
  });
}

// Fetched only while the dialog is open: a stale plan would price a release the
// remote has already moved past.
export function useReleasePlan(enabled: boolean) {
  return useQuery({
    queryKey: RELEASE_PLAN_KEY,
    queryFn: () => requestJson<ReleasePlan>("/api/harness/release-plan"),
    enabled,
    staleTime: 0,
    gcTime: 0,
  });
}

// Closing the dialog must discard the plan, not park it. `gcTime: 0` collects
// nothing while the hook stays mounted, so reopening would render the previous
// revision and version until the new request lands (#519).
export function useDiscardReleasePlan() {
  const queryClient = useQueryClient();
  return () => queryClient.removeQueries({ queryKey: RELEASE_PLAN_KEY });
}

// `previousTag` and `revision` are what the server compares the fresh remote
// against, never the thing to tag (#520, #521).
export function usePublishRelease() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (request: {
      step: SemverStep;
      previousTag: string | null;
      previousTagCommit: string | null;
      revision: string;
    }) => {
      const release = await requestJson<{ tag: string; revision: string }>(
        "/api/harness/release",
        { method: "POST", body: JSON.stringify(request) },
      );
      // Fetched, not invalidated: a query nobody holds open would refetch
      // nothing (#849).
      const inventoryRefreshed = await queryClient
        .fetchQuery({
          queryKey: INVENTORY_KEY,
          queryFn: fetchInventoryPrimitives,
          staleTime: 0,
        })
        .then(
          () => true,
          () => false,
        );
      return { tag: release.tag, inventoryRefreshed };
    },
    onSuccess: () => {
      void queryClient.cancelQueries({ queryKey: HARNESS_KEY });
      void fetchHarnessState().then(
        (state) => queryClient.setQueryData(HARNESS_KEY, state),
        () => queryClient.invalidateQueries({ queryKey: HARNESS_KEY }),
      );
    },
    // A refused plan comes back with the one that replaces it. Without a
    // replacement the old plan is asked for again, never left standing (#521).
    onError: (error) => {
      const plan = recomputedPlan(error);
      if (plan === null) {
        void queryClient.invalidateQueries({ queryKey: RELEASE_PLAN_KEY });
        return;
      }
      queryClient.setQueryData(RELEASE_PLAN_KEY, plan);
    },
  });
}

// A reply the dialog would crash on or render half-blank reads as absent, so
// the author is asked for a fresh plan instead.
function recomputedPlan(error: unknown): ReleasePlan | null {
  if (!(error instanceof HttpError)) {
    return null;
  }
  // An HttpError body, read field by field; `plan` stays unknown.
  const plan = (error.body as { plan?: unknown } | undefined)?.plan;
  if (plan === null || typeof plan !== "object") {
    return null;
  }
  // An object, checked above; every field is checked below.
  const shape = plan as Partial<ReleasePlan>;
  const versions = shape.versions;
  const complete =
    typeof shape.revision === "string" &&
    typeof shape.defaultBranch === "string" &&
    typeof shape.reason === "string" &&
    isOneOf(shape.proposedStep, STEPS) &&
    isNullableString(shape.previousTag) &&
    isNullableString(shape.previousTagCommit) &&
    versions !== undefined &&
    versions !== null &&
    STEPS.every((step) => typeof versions[step] === "string") &&
    isArrayOf(shape.delta, isMovement) &&
    isArrayOf(shape.findings, isFinding) &&
    (shape.blocked === null || isOneOf(shape.blocked, BLOCKS));
  // Every field was checked above.
  return complete ? (plan as ReleasePlan) : null;
}

const STEPS = ["major", "minor", "patch"] as const;
// Spelled as keys, so a new block fails the typecheck until it is listed.
const BLOCKS = Object.keys({
  "empty-delta": null,
  "root-skill-file": null,
} satisfies Record<ReleaseBlock, null>);
// Spelled as keys, so a new type fails the typecheck until it is listed.
const PRIMITIVE_TYPES = Object.keys({
  skill: null,
  prompt: null,
} satisfies Record<HarnessPrimitiveType, null>);
const MOVEMENT_KINDS = ["added", "changed", "removed", "renamed"] as const;
// The release list groups rows by change, so a row without one is never shown.
const CHANGES = Object.keys({
  addition: null,
  edit: null,
  deletion: null,
  rename: null,
} satisfies Record<HarnessChange, null>);
const PROBLEMS = [
  "missing-manifest",
  "invalid-frontmatter",
  "empty-description",
] as const;

const isOneOf = <T extends string>(
  value: unknown,
  allowed: readonly T[],
  // Widened only to ask includes() about any value.
): boolean => allowed.includes(value as T);

const isNullableString = (value: unknown): boolean =>
  value === null || typeof value === "string";

const isArrayOf = (
  value: unknown,
  element: (entry: Record<string, unknown>) => boolean,
): boolean =>
  Array.isArray(value) &&
  value.every(
    (entry) =>
      entry !== null &&
      typeof entry === "object" &&
      // A non-null object, checked above; `element` checks its fields.
      element(entry as Record<string, unknown>),
  );

const isMovement = (entry: Record<string, unknown>): boolean =>
  isOneOf(entry.type, PRIMITIVE_TYPES) &&
  isOneOf(entry.kind, MOVEMENT_KINDS) &&
  isOneOf(entry.change, CHANGES) &&
  typeof entry.name === "string" &&
  (entry.kind === "renamed"
    ? typeof entry.previousName === "string"
    : entry.previousName === undefined) &&
  isNullableString(entry.author);

const isFinding = (entry: Record<string, unknown>): boolean =>
  typeof entry.skill === "string" && isOneOf(entry.problem, PROBLEMS);

const fetchHarnessState = () =>
  requestJson<HarnessState>("/api/harness/refresh", { method: "POST" });

const skillFolderScanQuery = (source: string | null) =>
  queryOptions({
    queryKey: ["harness", "import-skills-check", source] as const,
    queryFn: () =>
      requestJson<SkillFolderScan>("/api/harness/import/skills/check", {
        method: "POST",
        body: JSON.stringify({ source }),
      }),
    // The disk is the author's to change while the dialog is open.
    staleTime: 0,
    gcTime: 0,
  });

/** The skill folders inside one chosen folder, each with its verdict; null asks nothing. */
export function useSkillFolderScan(source: string | null) {
  return useQuery({
    ...skillFolderScanQuery(source),
    enabled: source !== null,
  });
}

// Invalidated whatever the answer: a partial run changed the Harness too.
export function useImportSkills() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (request: ImportSkillsInput) =>
      requestJson<{ outcomes: SkillFolderOutcome[] }>(
        "/api/harness/import/skills",
        {
          method: "POST",
          body: JSON.stringify(request),
        },
      ),
    onSettled: () => queryClient.invalidateQueries({ queryKey: HARNESS_KEY }),
  });
}

// One name check of Import prompts.
const importPromptCheckQuery = (name: string) =>
  queryOptions({
    queryKey: ["harness", "prompt-check", name] as const,
    queryFn: () =>
      requestJson<ImportPromptCheck>("/api/harness/prompt/check", {
        method: "POST",
        body: JSON.stringify({ name }),
      }),
    // The disk is the author's to change while the dialog is open.
    staleTime: 0,
    gcTime: 0,
  });

/** Each listed name's check: whether the Harness holds it. */
export function useImportPromptChecks(names: readonly string[]) {
  return useQueries({
    queries: names.map((name) => importPromptCheckQuery(name)),
  });
}

// One call for the batch; the read places the rows it wrote. Invalidated
// whatever the answer: a broken answer may follow a partial write.
export function useImportPrompts() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (prompts: PromptImportDraft[]) =>
      requestJson<ImportPromptsAnswer>("/api/harness/prompts/import", {
        method: "POST",
        body: JSON.stringify({ prompts }),
      }),
    onSettled: () => queryClient.invalidateQueries({ queryKey: HARNESS_KEY }),
  });
}

// A read on a press, not a screen's server-state: it fills the edit dialog
// once and is never shown as it ages.
export function useReadPrompt() {
  return useMutation({
    mutationFn: (name: string) =>
      requestJson<PromptFile>("/api/harness/prompt/read", {
        method: "POST",
        body: JSON.stringify({ name }),
      }),
  });
}

// Invalidated rather than written, like Import prompts: the read places the row.
export function useEditPrompt() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (request: PromptEdit) =>
      requestJson<{ name: string }>("/api/harness/prompt/edit", {
        method: "POST",
        body: JSON.stringify(request),
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: DELETION_CHECK_KEY });
      return queryClient.invalidateQueries({ queryKey: HARNESS_KEY });
    },
  });
}

type PromoteOutcome = { branch: string; pullRequestUrl: string };

// A type and a name travel, never a path; the row's new stage is read from
// git (#577).
export function usePromotePrimitive() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (request: PrimitiveRef) =>
      requestJson<PromoteOutcome>("/api/harness/promote", {
        method: "POST",
        body: JSON.stringify(request),
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: HARNESS_KEY });
    },
  });
}

const PROGRESS_POLL_MS = 1000;
const PROGRESS_READ_TIMEOUT_MS = 5000;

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

export class ProgressReadFailed extends Error {}

export class GitHubUnreadAfterRestart extends Error {}

export type ProposeRunEnd =
  | { kind: "ran"; report: BatchReport }
  | {
      kind: "restarted";
      report: Extract<RestartReport, { outcome: "read" }>;
    };

const NO_SUCH_RUN = "no-such-run";

type RunEnd = {
  resolve: (end: ProposeRunEnd) => void;
  reject: (error: Error) => void;
  restarted: () => Promise<ProposeRunEnd>;
};

export type ProposeRunSource =
  | { start: BatchRequest[] }
  | { follow: string; items: BatchRequest[] };

const startRun = async (items: BatchRequest[]) =>
  (
    await requestJson<{ runId: string }>("/api/harness/promote/batch", {
      method: "POST",
      body: JSON.stringify({ items }),
    })
  ).runId;

const isNoSuchRun = (error: unknown) =>
  error instanceof HttpError && error.status === 404;

export function useProposeRun() {
  const queryClient = useQueryClient();
  const [runId, setRunId] = useState<string | null>(null);
  const end = useRef<RunEnd | null>(null);
  const mutation = useMutation({
    mutationFn: async (source: ProposeRunSource) => {
      const before = queryClient.getQueryData<HarnessState>(HARNESS_KEY);
      const items = "follow" in source ? source.items : source.start;
      const started =
        "follow" in source ? source.follow : await startRun(source.start);
      const restarted = async (): Promise<ProposeRunEnd> => {
        const after = await fetchHarnessState().catch(() => null);
        const report =
          before === undefined || after === null
            ? null
            : reportFromHarness(
                items.map(({ type, name }) => ({ type, name })),
                before,
                after,
              );
        if (report === null || report.outcome === "github-unread") {
          throw new GitHubUnreadAfterRestart();
        }
        return { kind: "restarted", report };
      };
      return new Promise<ProposeRunEnd>((resolve, reject) => {
        end.current = { resolve, reject, restarted };
        setRunId(started);
      });
    },
    onSettled: () => {
      void queryClient.invalidateQueries({ queryKey: HARNESS_KEY });
    },
  });
  const progress = useQuery({
    queryKey: ["harness", "propose-run", runId] as const,
    queryFn: async ({ signal }): Promise<RunProgress | typeof NO_SUCH_RUN> => {
      const run = end.current;
      try {
        const read = await readRunProgress(runId ?? "", signal);
        if (read.report !== null) {
          run?.resolve({ kind: "ran", report: read.report });
        }
        return read;
      } catch (error) {
        if (isNoSuchRun(error)) {
          run?.restarted().then(run.resolve, run.reject);
          return NO_SUCH_RUN;
        }
        run?.reject(new ProgressReadFailed());
        throw error;
      }
    },
    enabled: runId !== null,
    staleTime: 0,
    gcTime: 0,
    refetchInterval: (query) =>
      query.state.status === "error" ||
      query.state.data === NO_SUCH_RUN ||
      query.state.data?.report != null
        ? false
        : PROGRESS_POLL_MS,
    refetchIntervalInBackground: true,
  });

  return {
    mutation,
    outcomes:
      progress.data === undefined || progress.data === NO_SUCH_RUN
        ? []
        : progress.data.outcomes,
    reset: () => {
      end.current = null;
      setRunId(null);
      mutation.reset();
    },
  };
}

export type RunningProposeRun = { runId: string; progress: RunProgress };

export function useRunningProposeRun() {
  return useQuery({
    queryKey: ["harness", "running-propose-run"] as const,
    queryFn: async ({ signal }): Promise<RunningProposeRun | null> => {
      const { runId } = await requestJson<{ runId: string | null }>(
        "/api/harness/promote/batch",
        { signal },
      );
      if (runId === null) return null;
      return { runId, progress: await readRunProgress(runId, signal) };
    },
    staleTime: Number.POSITIVE_INFINITY,
    gcTime: 0,
  });
}

// The number the row showed is a claim: the server rechecks it against a fresh
// read before closing or reopening anything (#827).
type ProposalAction = "create" | "reopen" | "withdraw";

/** What a proposal press names: a primitive, or the categories list, which has no name. */
export type ProposalTarget = PrimitiveRef | { type: "categories" };

export const proposalTargetOf = ({
  type,
  name,
}: Pick<HarnessStageRow, "type" | "name">): ProposalTarget =>
  type === "categories" ? { type } : { type, name };

export function useProposalAction() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({
      action,
      ...body
    }: {
      action: ProposalAction;
      number?: number | null;
    } & ProposalTarget) =>
      requestJson<{ ok: true }>(`/api/harness/proposal/${action}`, {
        method: "POST",
        body: JSON.stringify(body),
      }),
    // A withdrawal that stops part-way has already changed the clone.
    onSettled: () => {
      void queryClient.invalidateQueries({ queryKey: HARNESS_KEY });
    },
  });
}

// The files a withdrawal would lose, read when its confirmation opens.
export function useWithdrawCheck(ref: PrimitiveRef) {
  return useQuery({
    queryKey: ["harness", "withdraw-check", ref.type, ref.name] as const,
    queryFn: () =>
      requestJson<{ files: string[] }>("/api/harness/proposal/withdraw/check", {
        method: "POST",
        body: JSON.stringify(ref),
      }),
    // The disk is the author's to change while the dialog is open.
    staleTime: 0,
    gcTime: 0,
  });
}

// Carries the origin/HEAD tree the row was read against, so the server can
// refuse a removal the remote has moved past (#580).
export function usePromoteDeletion() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (request: PrimitiveRef & { seenRemoteTree: string }) =>
      requestJson<PromoteOutcome>("/api/harness/promote/deletion", {
        method: "POST",
        body: JSON.stringify(request),
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: HARNESS_KEY });
    },
  });
}

// Skills gates Delete skill on it (#1385); the dialog confirms only against
// its own read, as `staleTime: 0` refetches on every mount. `gcTime: 0` drops
// the reading once nothing holds it.
export function useDeletionCheck() {
  return useQuery({
    queryKey: DELETION_CHECK_KEY,
    queryFn: () =>
      requestJson<
        Record<HarnessPrimitiveType, Record<string, PrimitiveDeletionCheck>>
      >("/api/harness/primitive/delete/check"),
    staleTime: 0,
    gcTime: 0,
  });
}

// The folder's facts where it is in the clone; null where nothing is to delete.
export const folderInClone = (check: PrimitiveDeletionCheck | undefined) =>
  check?.inClone === true ? check : null;

// Nothing here reaches a remote (#798). The tree is the folder the dialog's
// check read; the server refuses a folder that changed since.
export function useDeleteLocalPrimitive() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (request: PrimitiveRef & { seenWorkingTree: string }) =>
      requestJson<{ name: string }>("/api/harness/primitive/delete", {
        method: "POST",
        body: JSON.stringify(request),
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: HARNESS_KEY });
    },
  });
}

// The tree is the default-branch copy the dialog named; the server refuses one
// that moved since (#1375).
export function useDiscardChange() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (request: PrimitiveRef & { seenRemoteTree: string }) =>
      requestJson<{ name: string }>("/api/harness/primitive/discard", {
        method: "POST",
        body: JSON.stringify(request),
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: HARNESS_KEY });
    },
  });
}

// The token the server rebuilds at the press, read when a withdrawal from
// release opens its confirmation.
export function useReleaseWithdrawalCheck(ref: ProposalTarget) {
  return useQuery({
    queryKey: [
      "harness",
      "release-withdrawal-check",
      ref.type,
      ref.type === "categories" ? null : ref.name,
    ] as const,
    queryFn: () =>
      requestJson<{ confirmation: string }>(
        "/api/harness/release/withdraw/check",
        { method: "POST", body: JSON.stringify(ref) },
      ),
    // GitHub may move while the dialog is open.
    staleTime: 0,
    gcTime: 0,
  });
}

// `name` in the answer is the Pending proposal row the withdrawal leaves.
export function useWithdrawFromRelease() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (request: ProposalTarget & { confirmation: string }) =>
      requestJson<{ name: string }>("/api/harness/release/withdraw", {
        method: "POST",
        body: JSON.stringify(request),
      }),
    // A refusal re-reads too, so the dialog can name an open pull request.
    onSettled: () => {
      void queryClient.invalidateQueries({ queryKey: HARNESS_KEY });
    },
  });
}

// `hasRequest` never leaves the browser; it only picks the notice's sentence
// (#915).
export function useRestorePrimitive() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (
      request: PrimitiveRef & { seenHeadCommit: string; hasRequest: boolean },
    ) => {
      const restored = await requestJson<{ name: string; commit: string }>(
        "/api/harness/primitive/restore",
        {
          method: "POST",
          body: JSON.stringify({
            type: request.type,
            name: request.name,
            seenHeadCommit: request.seenHeadCommit,
          }),
        },
      );
      // The folder is on disk from here on, whatever the re-read answers.
      void queryClient.cancelQueries({ queryKey: HARNESS_KEY });
      const state = await fetchHarnessState().then(
        (fresh) => {
          queryClient.setQueryData(HARNESS_KEY, fresh);
          return fresh;
        },
        () => {
          void queryClient.invalidateQueries({ queryKey: HARNESS_KEY });
          return null;
        },
      );
      return {
        type: request.type,
        name: restored.name,
        hasRequest: request.hasRequest,
        // A local success is never presented as a verified remote one: the
        // review stage is what GitHub answered, and it stands for the status.
        statusRead: state !== null && state.stages.review.outcome === "read",
      };
    },
  });
}

// A refresh carries the answer, so it is written straight into the cache.
export function useRefreshHarness() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: fetchHarnessState,
    onSuccess: (state) => {
      // Cancel the plain read first, or a slower GET repaints the older
      // picture. Not awaited: waiting on the aborted request would hold the
      // mutation open across a remount.
      void queryClient.cancelQueries({ queryKey: HARNESS_KEY });
      queryClient.setQueryData(HARNESS_KEY, state);
      // A plan opened during the re-read read the refs it rewrote (#1592).
      void queryClient.invalidateQueries({ queryKey: RELEASE_PLAN_KEY });
    },
  });
}
