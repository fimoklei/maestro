import type { WriteReport } from "@maestro/core";
import { useId } from "react";
import { ACTIONS } from "../ui/busy-copy";
import { REMOVE_SKILL } from "../ui/control-labels";
import { Dialog, dialogRun } from "../ui/dialog";
import { DialogGroupHeading } from "../ui/dialog-group-heading";
import { GroupedList, type GroupedListGroup } from "../ui/grouped-list";
import { Notice, type NoticeContent } from "../ui/notice";
import { Report } from "../ui/report";

import { CHECKING_LOCAL_EDITS, WRITES_TO } from "./deploy-state-copy";
import type { DeployStateNotice } from "./notice-copy";
import { keptUnverifiedNotice } from "./remove-edits-notice-copy";
import {
  REMOVAL_TARGETS,
  REMOVE_ONLY_FROM_TARGETS,
  type RemoveDialogTarget,
  type RemoveLedgerRow,
  removeLedgerRows,
  removeOutcomeReport,
  removeTargetsHeading,
  removeTitle,
} from "./remove-ledger-rows";
import type { RemovePreflightView } from "./remove-preflight-view";

// No per-folder remove: apm's uninstall has no -t, and faking one orphans
// the other folders' files.
const ledgerGroup = (
  rows: readonly (RemoveLedgerRow & { id: string })[],
  target: RemoveDialogTarget,
): GroupedListGroup[] => [
  {
    tone: "neutral",
    legend: null,
    rows: rows.map((row) => {
      const note = row.folder?.muted ? row.folder.note : null;
      const sentence = [note, row.status].filter((part) => part !== null);
      return {
        key: row.key,
        name: row.name,
        // Named as the table names it; the full path on hover.
        ...(target.kind === "repo" ? { title: target.repoPath } : {}),
        ...(row.folder === undefined
          ? {}
          : { machineName: true, muted: row.folder.muted }),
        sentence: sentence.length === 0 ? undefined : sentence.join(" · "),
        tone: row.drift ? "attention" : undefined,
        id: row.id,
      };
    }),
  },
];

// Modal confirm for removing a deployed skill; the host owns the request state.
export function RemoveSkillDialog({
  skillName,
  version,
  target,
  isRemoving,
  error,
  restated,
  outcome,
  preflight,
  onCancel,
  onConfirm,
}: {
  skillName: string;
  // Required: a caller that cannot name the version passes null.
  version: string | null;
  target: RemoveDialogTarget;
  isRemoving: boolean;
  // One prop, so the screen cannot state a warning and a refusal at once.
  preflight: RemovePreflightView;
  // A failed removal; a refused `preflight` happens before confirm.
  error: DeployStateNotice | null;
  // A removal the server did not run because the copy's cost changed; the
  // removal is still on offer.
  restated: DeployStateNotice | null;
  // Null where the probe proved nothing: an unobserved outcome is never drawn.
  outcome: WriteReport | null;
  onCancel: () => void;
  onConfirm: () => void;
}) {
  const awaitingCheck =
    preflight.kind === "offered" &&
    preflight.check.kind === "unanswered" &&
    preflight.check.warning === "checking";
  const refused = preflight.kind === "refused";
  const keptUnverified =
    preflight.kind === "offered" ? (preflight.keptUnverified ?? []) : [];
  // At most one failure: a refusal comes before confirm, an error after it.
  const failure: NoticeContent | null =
    error !== null
      ? { ...error, level: "error" }
      : preflight.kind === "refused"
        ? { ...preflight.notice, level: "error" }
        : null;
  const report =
    error !== null && outcome !== null
      ? removeOutcomeReport(target, outcome)
      : null;

  // One id per row: a reference list joins with spaces, text in one element
  // does not reliably.
  const dialogId = useId();
  const leadInId = `${dialogId}-lead-in`;
  // No ledger after a refusal, or after a failure: the report, if any, replaces it.
  const ledgered = !refused && error === null;
  const rows = ledgered
    ? removeLedgerRows(target, preflight.check).map((row, index) => ({
        ...row,
        id: `${dialogId}-target-${index}`,
      }))
    : [];

  const band = ledgered ? (
    <>
      {/* Not a live region: the rows below already announce themselves. */}
      <div id={leadInId}>
        <DialogGroupHeading
          as="h3"
          label={
            target.kind === "global"
              ? WRITES_TO
              : removeTargetsHeading(rows.length)
          }
          count={null}
          dot={null}
        />
      </div>
      <GroupedList
        groups={ledgerGroup(rows, target)}
        checklist={null}
        live={REMOVAL_TARGETS}
      />
    </>
  ) : null;

  const keptShown = ledgered && keptUnverified.length > 0 && restated === null;
  const below =
    !keptShown && !(ledgered && restated !== null) ? null : (
      <>
        {!keptShown ? null : (
          <Notice
            trigger="load"
            notice={{
              ...keptUnverifiedNotice(keptUnverified),
              level: "warning",
            }}
          />
        )}
        {/* Amber: nothing failed or was deleted, the price went up. It carries
            the confirm, so the footer offers none. */}
        {restated === null ? null : (
          <Notice
            trigger="user-action"
            notice={{
              ...restated,
              level: "warning",
              action: {
                label: REMOVE_SKILL,
                onClick: onConfirm,
                busy: isRemoving ? "remove" : undefined,
              },
            }}
          />
        )}
      </>
    );

  const run = dialogRun({
    source:
      restated !== null
        ? { bodyBusyLabel: ACTIONS.remove.busy }
        : refused && !isRemoving
          ? null
          : {
              label: REMOVE_SKILL,
              verb: "remove",
              tone: "danger",
              // The rows name no cost while the check runs.
              unavailable: awaitingCheck ? CHECKING_LOCAL_EDITS : null,
              onRun: onConfirm,
            },
    running: isRemoving,
    outcome: refused || report !== null,
  });

  return (
    <Dialog
      title={removeTitle(skillName)}
      version={version}
      description={
        report !== null
          ? `${report.heading}.`
          : ledgered
            ? REMOVE_ONLY_FROM_TARGETS
            : null
      }
      {...run}
      failure={failure}
      describedBy={
        ledgered ? [leadInId, ...rows.map((row) => row.id)].join(" ") : null
      }
      fieldsChanged={false}
      band={
        report === null ? band : <Report lead={null} groups={report.groups} />
      }
      below={below}
      onClose={onCancel}
    >
      {null}
    </Dialog>
  );
}
