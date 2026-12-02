import { useEffect, useRef } from "react";
import { type ScreenWrites, useWriteAction } from "../ui/use-write-action";
import { proposeBatchNotice } from "./propose-batch-copy";
import { ProposeBatchDialog } from "./propose-batch-dialog";
import { batchItemOf } from "./propose-batch-view";
import { type RunningProposeRun, useProposeRun } from "./use-harness";

export function ReattachedProposeRun({
  attached,
  origin,
  screen,
  onClose,
}: {
  attached: RunningProposeRun;
  origin: string;
  screen: ScreenWrites;
  onClose: () => void;
}) {
  const run = useProposeRun();
  const write = useWriteAction(run.mutation, {
    screen,
    action: "propose",
    subject: () => null,
    failure: proposeBatchNotice,
  });
  const followed = useRef(false);
  const { run: follow } = write;
  useEffect(() => {
    if (followed.current) return;
    followed.current = true;
    follow({ follow: attached.runId, items: attached.progress.items });
  }, [follow, attached]);

  const outcomes = longerOf(run.outcomes, attached.progress.outcomes);
  return (
    <ProposeBatchDialog
      items={attached.progress.items.map(batchItemOf)}
      origin={origin}
      confirming={false}
      outcomes={outcomes}
      running={write.phase === "running" || run.mutation.isIdle}
      report={run.mutation.data ?? null}
      failure={write.failure}
      onConfirm={() => {}}
      onClose={onClose}
    />
  );
}

const longerOf = <T,>(newest: readonly T[], first: readonly T[]) =>
  newest.length >= first.length ? newest : first;
