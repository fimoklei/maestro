import type { BulkRemoveTarget } from "@maestro/core";
import { useQueries, useQueryClient } from "@tanstack/react-query";
import {
  type RemovePreflightView,
  refusedPreflightCode,
  removePreflightView,
} from "../deploy-state/remove-preflight-view";
import { removePreflightQueryOptions } from "../deploy-state/use-remove-preflight";
import { invalidateTarget } from "../inventory/use-deploy-skill";
import { useScreenWrites, useWriteAction } from "../ui/use-write-action";
import { BulkRemoveDialog } from "./bulk-remove-dialog";
import { bulkRemoveDialogView } from "./bulk-remove-dialog-view";
import { bulkRemoveReportView } from "./bulk-remove-report-view";
import type { BulkRemoveCandidate } from "./bulk-remove-targets";
import { useBulkRemove } from "./use-bulk-remove";

// Stands in for a missing result: a running check, never a clean copy.
const STILL_CHECKING: RemovePreflightView = {
  kind: "offered",
  check: { kind: "unanswered", warning: "checking" },
};

// Mounted only while the dialog is open: the checks unmount with it, so a
// reopen measures again. A disabled query keeps its observer and its data.
export function BulkRemoveRun({
  skillName,
  targets,
  onClose,
}: {
  skillName: string;
  targets: BulkRemoveCandidate[];
  onClose: () => void;
}) {
  const run = useBulkRemove();
  // The Report states the run, its request failure included.
  const removeWrite = useWriteAction(run, {
    screen: useScreenWrites(),
    action: "remove",
    subject: () => null,
    failure: () => null,
  });
  const queryClient = useQueryClient();

  // On the way out, not when the request settles: the report is still being
  // read. A dialog that removed nothing has nothing to re-read.
  const close = () => {
    if (!run.isIdle) {
      for (const candidate of targets) {
        invalidateTarget(queryClient, candidate.target);
      }
    }
    onClose();
  };

  // Every target's own check, parallel and never cached (#337). The screen and
  // the run read the same view.
  const checks = useQueries({
    queries: targets.map((candidate) =>
      removePreflightQueryOptions(skillName, candidate.target),
    ),
    combine: (results) =>
      results.map((result, index) => ({
        view: removePreflightView(
          {
            data: result.data,
            error: result.error,
            fetchStatus: result.fetchStatus,
            isError: result.isError,
          },
          targets[index]?.mark ?? null,
        ),
        // This target's own receipt, from this target's own check (#458).
        receipt: result.data?.receipt,
      })),
  });

  const view = bulkRemoveDialogView(
    targets.map((candidate, index) => ({
      label: candidate.label,
      version: candidate.version,
      mark: candidate.mark,
      // A missing answer is a running check, never a clean copy.
      preflight: checks[index]?.view ?? STILL_CHECKING,
    })),
  );

  const confirm = () => {
    const entries: BulkRemoveTarget[] = targets.map((candidate, index) => {
      const check = checks[index];
      const refused = refusedPreflightCode(check?.view ?? STILL_CHECKING);
      const receipt = check?.receipt;
      return {
        target: candidate.target,
        // This target's own receipt, from this target's own check (#458).
        ...(receipt === undefined ? {} : { confirmedRemovalReceipt: receipt }),
        ...(refused === null ? {} : { refused }),
      };
    });
    removeWrite.run({ name: skillName, targets: entries });
  };

  return (
    <BulkRemoveDialog
      skillName={skillName}
      targetCount={targets.length}
      view={view}
      isRemoving={removeWrite.phase === "running"}
      report={bulkRemoveReportView({
        targets: targets.map((candidate, index) => {
          const checked = checks[index]?.view;
          return {
            ...candidate,
            refusal: checked?.kind === "refused" ? checked.notice : null,
          };
        }),
        report: run.data,
        error: run.error,
      })}
      onCancel={close}
      onConfirm={confirm}
    />
  );
}
