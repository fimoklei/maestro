import { useState } from "react";
import { GatedButton } from "../ui/gated-button";
import { useScreenReport } from "../ui/use-write-action";
import { PROPOSE_CHANGES } from "./propose-batch-copy";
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
  const run = useProposeRun(useScreenReport());

  const start = () => {
    const sent = [...chosen];
    setItems(sent);
    // A batch without a deletion runs at once.
    if (!sent.some((item) => item.change === "deletion")) {
      run.start(sent.map(batchRequest));
    }
  };
  const close = () => {
    const reported = run.report !== null;
    setItems(null);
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
          confirming={run.phase === "idle"}
          outcomes={run.outcomes}
          running={run.phase === "running"}
          report={run.report}
          failure={run.failure}
          onConfirm={() => run.start(items.map(batchRequest))}
          onClose={close}
        />
      )}
    </>
  );
}
