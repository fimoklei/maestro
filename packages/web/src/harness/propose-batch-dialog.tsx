import type { BatchReport } from "@maestro/core";
import { Dialog, dialogRun } from "../ui/dialog";
import { GroupedList } from "../ui/grouped-list";
import { Report } from "../ui/report";
import { BatchDeletionConfirmation } from "./batch-deletion-confirmation";
import { BatchOutcomeCell } from "./batch-outcome-cell";
import {
  NOT_IN_NEXT_RELEASE,
  noGhNotice,
  notInNextReleaseNotice,
  PROPOSE_CHANGES,
  proposeBatchHeading,
  proposeBatchTitle,
} from "./propose-batch-copy";
import {
  type BatchItem,
  reportGroups,
  restartedReportGroups,
  runningGroups,
} from "./propose-batch-view";
import type { ProposeRunEnd, ProposeRunPhase } from "./use-propose-run";

export type ProposeBatchStep =
  | { phase: "confirming"; onConfirm: () => void }
  | ProposeRunPhase;

// The type and the outcome, in spacing steps: 88px and 72px, as the release
// dialog and the Harness pull-request column set them.
const RUNNING_SLOTS = [22, 18];

const missingOf = (report: BatchReport) =>
  report.proposed.filter((each) => each.pullRequest.state === "missing").length;

const noGhMissing = (end: ProposeRunEnd | null) =>
  end?.kind === "ran" && end.report.gh === "absent" ? missingOf(end.report) : 0;

const endReport = (end: ProposeRunEnd, items: readonly BatchItem[]) => {
  if (end.kind === "restarted") {
    const { proposed, missing } = end.report;
    return {
      heading: proposeBatchHeading(
        proposed.length,
        proposed.length + missing.length,
        items.length,
      ),
      groups: restartedReportGroups(end.report, items),
    };
  }
  const { report } = end;
  return {
    heading: proposeBatchHeading(
      report.proposed.length - missingOf(report),
      report.proposed.length,
      items.length,
    ),
    groups: reportGroups(report, items),
  };
};

// A batch with a deletion opens on its confirmation first; a batch without one
// opens running. The Report lands in the same dialog, which cannot close while
// the batch runs.
export function ProposeBatchDialog({
  items,
  origin,
  step,
  onClose,
}: {
  items: readonly BatchItem[];
  /** The repository the deletions leave, host dropped: owner/repo. */
  origin: string;
  step: ProposeBatchStep;
  onClose: () => void;
}) {
  const confirming = step.phase === "confirming";
  const running = step.phase === "running";
  const outcomes = step.phase === "running" ? step.outcomes : [];
  const report = step.phase === "report" ? step.end : null;
  const failure = step.phase === "failed" ? step.failure : null;
  // The write needs each deletion's default-branch tree: without one the
  // confirmation is blocked before the press.
  const untreed = items
    .filter(
      (item) => item.change === "deletion" && item.seenRemoteTree === null,
    )
    .map((item) => item.name);
  const blocked = confirming && untreed.length > 0;
  const run = dialogRun({
    // The footer holds the busy label while it runs, then only Close.
    source:
      step.phase === "confirming"
        ? {
            label: proposeBatchTitle(items.length),
            verb: "propose",
            tone: "danger",
            unavailable: blocked ? NOT_IN_NEXT_RELEASE : null,
            onRun: step.onConfirm,
          }
        : running
          ? {
              label: PROPOSE_CHANGES,
              verb: "propose",
              tone: "primary",
              unavailable: null,
              onRun: () => {},
            }
          : null,
    running,
    outcome: report !== null,
  });

  return (
    <Dialog
      title={proposeBatchTitle(items.length)}
      version={null}
      description={null}
      {...run}
      // Without gh, one warning above the footer gives every row's next step.
      failure={
        noGhMissing(report) > 0
          ? { level: "warning", ...noGhNotice(noGhMissing(report)) }
          : blocked
            ? notInNextReleaseNotice(untreed)
            : failure
      }
      describedBy={null}
      fieldsChanged={false}
      band={null}
      below={null}
      onClose={onClose}
    >
      {confirming ? (
        <BatchDeletionConfirmation items={items} origin={origin} />
      ) : report === null ? (
        failure === null ? (
          <GroupedList
            groups={runningGroups(items, outcomes).map((group) => ({
              ...group,
              rows: group.rows.map(({ standing, type, ...row }) => ({
                ...row,
                slots: [
                  type,
                  <BatchOutcomeCell key={row.key} standing={standing} />,
                ],
              })),
            }))}
            checklist={null}
            slots={RUNNING_SLOTS}
            live={null}
          />
        ) : null
      ) : (
        <Report {...endReport(report, items)} />
      )}
    </Dialog>
  );
}
