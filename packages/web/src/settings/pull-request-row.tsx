import { useId, useState } from "react";
import {
  PULL_REQUEST_LABEL,
  PULL_REQUEST_ROW,
  type PullRequestRowState,
  pullRequestRow,
  VIEW_ON_HARNESS,
} from "../categories/pull-request-copy";
import { GatedButton } from "../ui/gated-button";
import { StatusBadge } from "../ui/status-badge";
import { TextLink } from "../ui/text-link";
import { useReadSkeleton } from "../ui/use-read-skeleton";
import { CreatePullRequest } from "./create-pull-request";
import { SettingsRow } from "./settings-row";

// The row Propose to Harness (#1910): where the operator's
// categories pull request stands, and Create or Update pull request.
export function PullRequestRow({
  row: latest,
  report,
}: {
  row: PullRequestRowState;
  /** The screen's status region, for the busy label and the done sentence. */
  report: (write: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const sentenceId = useId();
  const { visible: skeleton } = useReadSkeleton(
    latest.state === "reading" && !latest.listEmpty,
  );
  const row: PullRequestRowState = skeleton
    ? { state: "reading", listEmpty: false }
    : latest;
  const view = pullRequestRow(row);
  const unavailable =
    view.blocked?.statedIn === "sentence"
      ? { statedBy: sentenceId }
      : (view.blocked?.cause ?? null);
  return (
    <>
      <SettingsRow
        name={PULL_REQUEST_ROW}
        description={view.sentence ?? undefined}
        descriptionId={sentenceId}
        heldSentence={
          row.state !== "reading" ? undefined : skeleton ? "skeleton" : "blank"
        }
        busy={row.state === "reading"}
        detail={
          view.open === null ? undefined : (
            <>
              <StatusBadge reading={view.open} busy={false} />
              <TextLink to="/harness">{VIEW_ON_HARNESS}</TextLink>
            </>
          )
        }
        control={
          <GatedButton
            variant="quiet"
            label={PULL_REQUEST_LABEL[view.mode]}
            unavailable={unavailable}
            onClick={() => setOpen(true)}
          />
        }
      />
      {open ? (
        <CreatePullRequest
          mode={view.mode}
          update={row.state === "own-open" ? row.number : null}
          closed={row.state === "closed" ? row.number : null}
          report={report}
          onClose={() => setOpen(false)}
        />
      ) : null}
    </>
  );
}
