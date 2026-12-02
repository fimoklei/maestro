import { useState } from "react";
import { GatedButton } from "../ui/gated-button";
import { useScreenWrites, useWriteAction } from "../ui/use-write-action";
import { PROPOSE_CHANGES, proposeBatchNotice } from "./propose-batch-copy";
import { ProposeBatchDialog } from "./propose-batch-dialog";
import { type BatchItem, batchRequest } from "./propose-batch-view";
import { useProposeRun } from "./use-harness";

// The selection bar's Propose changes and the dialog it runs in.
export function ProposeBatchAction({
  chosen,
  origin,
  onSelectionSpent,
}: {
  /** The ticked rows, in table order. */
  chosen: readonly BatchItem[];
  /** The repository, host dropped: owner/repo. */
  origin: string;
  onSelectionSpent: () => void;
}) {
  // Held from the press, so a re-read under the dialog never renames its rows.
  const [items, setItems] = useState<readonly BatchItem[] | null>(null);
  const [started, setStarted] = useState(false);
  const run = useProposeRun();
  const write = useWriteAction(run.mutation, {
    screen: useScreenWrites(),
    action: "propose",
    subject: () => null,
    failure: proposeBatchNotice,
  });

  const propose = (sent: readonly BatchItem[]) => {
    setStarted(true);
    write.run({ start: sent.map(batchRequest) });
  };
  const start = () => {
    const sent = [...chosen];
    setItems(sent);
    // A batch without a deletion runs at once.
    if (!sent.some((item) => item.change === "deletion")) {
      propose(sent);
    }
  };
  const close = () => {
    const reported = run.mutation.data !== undefined;
    setItems(null);
    setStarted(false);
    run.reset();
    if (reported) onSelectionSpent();
  };

  return (
    <>
      <GatedButton
        variant="primary"
        size="sm"
        label={PROPOSE_CHANGES}
        unavailable={null}
        onClick={start}
      />
      {items === null ? null : (
        <ProposeBatchDialog
          items={items}
          origin={origin}
          confirming={!started}
          outcomes={run.outcomes}
          running={write.phase === "running"}
          report={run.mutation.data ?? null}
          failure={write.failure}
          onConfirm={() => propose(items)}
          onClose={close}
        />
      )}
    </>
  );
}
