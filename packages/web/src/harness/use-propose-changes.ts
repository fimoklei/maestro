import { useState } from "react";
import type { DialogSlotState } from "../ui/use-dialog-slot";
import type { HarnessDialogPayloads } from "./harness-dialogs";
import type { ProposeBatchStep } from "./propose-batch-dialog";
import {
  type BatchItem,
  batchItemOf,
  batchRequest,
} from "./propose-batch-view";
import { useProposeRun, useRunningProposeRun } from "./use-propose-run";

export function useProposeChanges({
  dialog,
  report,
  onSelectionSpent,
}: {
  dialog: DialogSlotState<HarnessDialogPayloads>;
  report: (write: string) => void;
  onSelectionSpent: () => void;
}) {
  const run = useProposeRun(report);
  const running = useRunningProposeRun().data ?? null;
  const [reattached, setReattached] = useState<string | null>(null);
  if (
    running !== null &&
    running.runId !== reattached &&
    run.phase === null &&
    dialog.standing === null
  ) {
    setReattached(running.runId);
    run.follow(running);
    dialog.openUnlessStanding(
      "propose-run",
      running.progress.items.map(batchItemOf),
    );
  }
  const start = (items: readonly BatchItem[]) =>
    run.start(items.map(batchRequest));

  return {
    propose: (chosen: readonly BatchItem[]) => {
      const items = [...chosen];
      dialog.open("propose-run", items);
      if (!items.some((item) => item.change === "deletion")) start(items);
    },
    step: (items: readonly BatchItem[]): ProposeBatchStep =>
      run.phase ?? { phase: "confirming", onConfirm: () => start(items) },
    close: () => {
      if (run.phase?.phase === "report") onSelectionSpent();
      run.reset();
      dialog.close("propose-run");
    },
  };
}
