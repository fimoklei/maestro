// Retries at the release and Selection the server recorded (#951, #1363).
import type {
  PendingOperation,
  RetryTargetOperationResult,
} from "@maestro/core";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { requestJson } from "../api/http";
import {
  type DeployTarget,
  invalidateTarget,
  sameTarget,
} from "../inventory/use-deploy-skill";
import type { NoticeWords } from "../ui/notice";
import {
  type ScreenWrites,
  type Subject,
  useWriteAction,
} from "../ui/use-write-action";
import { retryNotice } from "./notice-copy";
import type { SkillMark } from "./skill-mark";

/** What a retry re-runs, and what it touched; null where a Report states the outcome. */
export type Retried = {
  operation: Pick<PendingOperation, "kind" | "release">;
  subject: Subject | null;
  mark: SkillMark;
};

type RetryVariables = Retried & { target: DeployTarget };

type RetryResponse = Omit<
  Extract<RetryTargetOperationResult, { ok: true }>,
  "ok"
>;

export type RetryOperation = {
  run: (
    target: DeployTarget,
    landed: ((answer: RetryResponse) => void) | null,
  ) => void;
  isRetrying: (target: DeployTarget) => boolean;
  /** The last retry's failure on this target, until the next retry starts. */
  failure: (target: DeployTarget) => NoticeWords | null;
  error: (target: DeployTarget) => unknown;
  /** The last retry that completed on this target, until the next one starts. */
  landed: (target: DeployTarget) => RetryResponse | null;
  reset: () => void;
};

export function useRetryOperation(
  screen: ScreenWrites,
  /** Null where the target holds no unfinished operation: nothing runs. */
  retried: (target: DeployTarget) => Retried | null,
): RetryOperation {
  const queryClient = useQueryClient();
  const mutation = useMutation({
    mutationFn: ({ target }: RetryVariables) =>
      requestJson<RetryResponse>("/api/deploy/retry", {
        method: "POST",
        body: JSON.stringify({ target }),
      }),
    // A failed retry may still have moved files, so the row re-reads either way.
    onSettled: (_data, _error, { target }) =>
      invalidateTarget(queryClient, target),
  });
  const write = useWriteAction(mutation, {
    screen,
    action: ({ operation }) => operation.kind,
    subject: (_data, { subject }) => subject,
    failure: (error) =>
      mutation.variables
        ? retryNotice(
            error,
            mutation.variables.operation,
            mutation.variables.mark,
          )
        : null,
  });
  const isFor = (target: DeployTarget) =>
    sameTarget(mutation.variables?.target, target);
  return {
    run: (target, landed) => {
      const run = retried(target);
      if (run !== null)
        write.run({ ...run, target }, { onSuccess: landed ?? undefined });
    },
    isRetrying: (target) => mutation.isPending && isFor(target),
    failure: (target) => (isFor(target) ? write.failure : null),
    error: (target) => (isFor(target) ? mutation.error : null),
    landed: (target) => (isFor(target) ? (mutation.data ?? null) : null),
    reset: mutation.reset,
  };
}
