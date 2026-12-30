import type { BatchReport } from "@maestro/core";
import { Dialog, dialogRun } from "../ui/dialog";
import { GroupedList } from "../ui/grouped-list";
import type { NoticeContent } from "../ui/notice";
import { Report } from "../ui/report";
import { BatchDeletionDescription } from "./batch-deletion-confirmation";
import { BatchOutcomeCell } from "./batch-outcome-cell";
import {
  NOT_IN_NEXT_RELEASE,
  noGhNotice,
  notInNextReleaseNotice,
  PROPOSE_CHANGES,
  proposeBatchHeading,
  proposeBatchTitle,
  proposeReportDescription,
} from "./propose-batch-copy";
import {
  type BatchItem,
  confirmationGroups,
  noGhCount,
  reportGroups,
  restartedReportGroups,
  runningGroups,
} from "./propose-batch-view";
import type { ProposeRunEnd, ProposeRunPhase } from "./use-propose-run";

export type ProposeBatchStep =
  { phase: "confirming"; onConfirm: () => void } | ProposeRunPhase;

const CONFIRMATION_SLOTS = [22, 18];
const RUNNING_SLOTS = [14, 32];

const missingOf = (report: BatchReport) =>
  report.proposed.filter((each) => each.pullRequest.state === "missing").length;

const noGhBar = (report: BatchReport): NoticeContent | null => {
  const count = noGhCount(report);
  return count === 0 ? null : { level: "warning", ...noGhNotice(count) };
};

const endReport = (end: ProposeRunEnd, items: readonly BatchItem[]) => {
  if (end.kind === "restarted") {
    const { proposed, missing } = end.report;
    return {
      description: proposeReportDescription(
        proposeBatchHeading(
          proposed.length,
          proposed.length + missing.length,
          items.length,
        ),
        proposed.length > 0,
      ),
      bar: null,
      groups: restartedReportGroups(end.report, items),
    };
  }
  const { report } = end;
  const opened = report.proposed.length - missingOf(report);
  return {
    description: proposeReportDescription(
      proposeBatchHeading(opened, report.proposed.length, items.length),
      opened > 0,
    ),
    bar: noGhBar(report),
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

  const ended = report === null ? null : endReport(report, items);

  return (
    <Dialog
      title={proposeBatchTitle(items.length)}
      version={null}
      announce={!confirming && ended !== null}
      description={
        confirming ? (
          <BatchDeletionDescription items={items} origin={origin} />
        ) : (
          (ended?.description ?? null)
        )
      }
      {...run}
      failure={blocked ? notInNextReleaseNotice(untreed) : failure}
      fieldsChanged={false}
      band={
        confirming ? (
          <GroupedList
            groups={confirmationGroups(items)}
            checklist={null}
            slots={CONFIRMATION_SLOTS}
            live={null}
          />
        ) : ended !== null ? (
          <Report
            bar={ended.bar}
            lead={null}
            stoppedHalfway={false}
            groups={ended.groups}
          />
        ) : failure === null ? (
          <GroupedList
            groups={runningGroups(items, outcomes).map((group) => ({
              ...group,
              rows: group.rows.map(({ standing, type, ...row }) => ({
                ...row,
                slots: [
                  type,
                  <BatchOutcomeCell key={row.key} standing={standing} />,
                ],
                problem: standing.state === "failed" ? standing.problem : null,
              })),
            }))}
            checklist={null}
            slots={RUNNING_SLOTS}
            live={null}
          />
        ) : null
      }
      below={null}
      onClose={onClose}
    >
      {null}
    </Dialog>
  );
}
