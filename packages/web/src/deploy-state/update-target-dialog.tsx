import type { CopyConsentRow, UpdatePreview } from "@maestro/core";
import { useState } from "react";
import { ACTIONS } from "../ui/busy-copy";
import type { ConsentOffer } from "../ui/consent";
import { UPDATE_TARGET } from "../ui/control-labels";
import { Dialog, dialogRun } from "../ui/dialog";
import { DialogFold } from "../ui/dialog-fold";
import { DIALOG_LIST, DialogRow } from "../ui/dialog-row";
import { GitHubMarkLink } from "../ui/github-mark-link";
import type { NoticeContent } from "../ui/notice";
import { PhraseText } from "../ui/phrase-text";
import { Report, type ReportGroup } from "../ui/report";
import { StatusBadge } from "../ui/status-badge";
import { StatusLine } from "../ui/status-line";
import { reading } from "../ui/status-reading";
import { WrittenTo, type WrittenToRow } from "../ui/written-to";
import type { DeployStateNotice } from "./notice-copy";
import { toolDisplayName } from "./tool-presentation";
import {
  type UpdateRunView,
  unconfirmedRows,
  updateOutcomeReport,
} from "./update-outcome-report";
import {
  ADDED_BY_THIS_DEPLOY,
  CHANGED,
  CHECK_EVERY_BOX,
  type ConsentKind,
  consentLabel,
  consentPlace,
  consentSentence,
  KEEP_WORK_BY_IMPORTING,
  LOADING_PREVIEW,
  NEW_IN_THIS_RELEASE,
  NO_CONTENT_CHANGES,
  NOT_ADDED,
  REMOVED_BY_THIS_RELEASE,
  RETRY_UPDATE,
  UNCHANGED,
  updateDescription,
  updateDialogTitle,
} from "./update-target-copy";
import type { GlobalFolderRef } from "./written-to-copy";

type WritesToFolder = GlobalFolderRef;

// The same grain the guard reads at, so one checkbox never stands for two copies (#952).
const consentKey = (row: CopyConsentRow) => `${row.name}:${row.tool ?? ""}`;

type BandSkill = {
  name: string;
  url: string | null | undefined;
  change: string;
};

function bandSkills(preview: UpdatePreview, atRisk: ReadonlySet<string>) {
  const listed: BandSkill[] = [
    ...preview.addedByThisDeploy.map((row) => ({
      ...row,
      change: ADDED_BY_THIS_DEPLOY,
    })),
    ...preview.changed.map((row) => ({ ...row, change: CHANGED })),
    ...preview.removed.map((name) => ({
      name,
      url: undefined,
      change: REMOVED_BY_THIS_RELEASE,
    })),
  ];
  const lifted = preview.unchanged.filter(
    (name) => atRisk.has(name) && !listed.some((row) => row.name === name),
  );
  return {
    rows: [
      ...listed,
      ...lifted.map((name) => ({ name, url: undefined, change: UNCHANGED })),
    ],
    unchanged: preview.unchanged.filter((name) => !lifted.includes(name)),
  };
}

function SkillBand({
  rows,
  consentsOf,
}: {
  rows: readonly BandSkill[];
  consentsOf: (name: string) => ConsentOffer[];
}) {
  return (
    <ul className={DIALOG_LIST}>
      {rows.map((row) => (
        <DialogRow
          key={row.name}
          lead={null}
          name={
            <span className="inline-flex items-center gap-tight font-ui">
              {row.name}
              {row.url === undefined ? null : (
                <GitHubMarkLink
                  page={
                    row.url === null
                      ? undefined
                      : { kind: "link", url: row.url }
                  }
                  name={row.name}
                  focusable={true}
                />
              )}
            </span>
          }
          trailing={
            <StatusBadge
              reading={reading(row.change, "neutral")}
              busy={false}
            />
          }
          problemId={undefined}
          problem={null}
          problemTrigger="silent"
          under={null}
          consent={consentsOf(row.name)}
          tone="neutral"
        />
      ))}
    </ul>
  );
}

type UpdateReportView = {
  /** Null where nothing read the outcome back: the notice says so. */
  description: string | null;
  groups: ReportGroup[];
  writtenTo: WrittenToRow[] | null;
  stoppedHalfway: boolean;
};

function landedGroups(
  preview: UpdatePreview,
  unlanded: ReadonlySet<string>,
): ReportGroup[] {
  const rows = (names: readonly string[]) =>
    names.filter((name) => !unlanded.has(name)).map((name) => ({ name }));
  return [
    {
      tone: "neutral",
      label: ACTIONS.deploy.done,
      landed: true,
      rows: rows(preview.addedByThisDeploy.map((row) => row.name)),
    },
    {
      tone: "neutral",
      label: CHANGED,
      landed: true,
      rows: rows(preview.changed.map((row) => row.name)),
    },
    {
      tone: "neutral",
      label: REMOVED_BY_THIS_RELEASE,
      landed: true,
      rows: rows(preview.removed),
    },
  ];
}

function reportOf(
  outcome: UpdateRunView,
  preview: UpdatePreview,
  folders: readonly WritesToFolder[] | null,
  retry: boolean,
): UpdateReportView {
  if (outcome.kind === "unknown") {
    return {
      description: null,
      groups: [],
      writtenTo: unconfirmedRows(folders ?? []),
      stoppedHalfway: false,
    };
  }
  const { unlanded, groups, ...report } = updateOutcomeReport({
    outcome,
    releases: { from: preview.release, to: preview.chosenRelease },
    removed: preview.removed,
    retry,
  });
  return {
    ...report,
    groups: [...groups, ...landedGroups(preview, unlanded)],
  };
}

// Prices an Update, asks for consent, and states what landed. The host owns the request.
export function UpdateTargetDialog({
  targetName,
  folders,
  preview,
  isLoading,
  error,
  blocked,
  outcome,
  isRunning = false,
  incomplete = false,
  onRetry = () => {},
  onCancel,
  onConfirm,
}: {
  targetName: string;
  /** Global's folders from the Deploy-state read; null on a repository. */
  folders: readonly WritesToFolder[] | null;
  // Null while loading and after a refusal: never price from a missing reading.
  preview: UpdatePreview | null;
  isLoading: boolean;
  error: DeployStateNotice | null;
  /** No update can be priced; the failure notice states why. */
  blocked: boolean;
  outcome?: UpdateRunView | null;
  isRunning?: boolean;
  /** The update did not finish: Retry update is offered. */
  incomplete?: boolean;
  onRetry?: () => void;
  onCancel: () => void;
  onConfirm: () => void;
}) {
  // Never leaves the screen: the server acts on the preview's receipt (#952).
  const [consented, setConsented] = useState<readonly string[]>([]);

  const heading = updateDialogTitle(targetName);
  const report =
    preview && outcome ? reportOf(outcome, preview, folders, incomplete) : null;
  const atRisk: { kind: ConsentKind; row: CopyConsentRow }[] =
    preview === null
      ? []
      : [
          ...preview.localEdits.discard.map((row) => ({
            kind: "discard" as const,
            row,
          })),
          ...preview.localEdits.unverified.map((row) => ({
            kind: "unverified" as const,
            row,
          })),
        ];
  const required = atRisk.map(({ row }) => consentKey(row));
  const consentComplete = required.every((key) => consented.includes(key));
  const noContentChanges =
    preview !== null &&
    preview.counts.changed === 0 &&
    preview.counts.removed === 0;

  const toggle = (key: string) =>
    setConsented((keys) =>
      keys.includes(key) ? keys.filter((held) => held !== key) : [...keys, key],
    );

  const failure: NoticeContent | null = error && { ...error, level: "error" };
  // The caller states why in `error`; without it the action still stays blocked.
  const unavailable = blocked
    ? (failure?.label ?? "")
    : consentComplete
      ? null
      : CHECK_EVERY_BOX;
  const run = dialogRun({
    source:
      report === null && (preview !== null || blocked)
        ? {
            label: UPDATE_TARGET,
            verb: "update",
            tone: "primary",
            unavailable,
            onRun: onConfirm,
          }
        : report !== null && incomplete
          ? {
              label: RETRY_UPDATE,
              verb: "update",
              tone: "primary",
              unavailable: null,
              onRun: onRetry,
            }
          : null,
    running: isRunning,
    outcome: report !== null,
  });

  const band =
    preview === null || report !== null
      ? null
      : bandSkills(preview, new Set(atRisk.map(({ row }) => row.name)));
  const consentsOf = (name: string): ConsentOffer[] =>
    preview === null
      ? []
      : atRisk
          .filter(({ row }) => row.name === name)
          .map(({ kind, row }) => ({
            label: (
              <PhraseText
                copy={consentLabel(kind, consentPlace(row, folders))}
              />
            ),
            sentence: (
              <PhraseText copy={consentSentence(kind, preview.chosenRelease)} />
            ),
            checked: consented.includes(consentKey(row)),
            disabled: isRunning,
            onToggle: () => toggle(consentKey(row)),
          }));
  const description =
    preview === null || report !== null ? null : (
      <PhraseText
        copy={updateDescription({
          counts: preview.counts,
          from: preview.release,
          to: preview.chosenRelease,
          writesTo:
            folders?.flatMap((folder) =>
              folder.detected && folder.former !== true ? [folder.path] : [],
            ) ?? null,
          notDetected: (folders ?? []).flatMap((folder) =>
            !folder.detected && folder.former !== true
              ? [toolDisplayName(folder.tool)]
              : [],
          ),
          becomesEmpty: preview.selection.desired.length === 0,
        })}
      />
    );
  const writtenTo =
    report?.writtenTo == null ? null : <WrittenTo rows={report.writtenTo} />;
  const reported =
    report !== null && preview !== null && report.description !== null
      ? { ...report, description: report.description, preview }
      : null;

  return (
    <Dialog
      title={heading}
      version={null}
      announce={reported !== null}
      description={reported === null ? description : reported.description}
      {...run}
      failure={failure}
      fieldsChanged={consented.length > 0}
      band={
        reported !== null ? (
          <Report
            bar={null}
            lead={writtenTo}
            stoppedHalfway={reported.stoppedHalfway}
            groups={reported.groups}
          />
        ) : report !== null ? (
          writtenTo
        ) : band === null || band.rows.length === 0 ? null : (
          <SkillBand rows={band.rows} consentsOf={consentsOf} />
        )
      }
      below={
        reported !== null ? (
          <Folds
            preview={reported.preview}
            unchanged={reported.preview.unchanged}
            newInRelease={false}
            keepEdits={false}
          />
        ) : preview === null || band === null ? null : (
          <Folds
            preview={preview}
            unchanged={band.unchanged}
            newInRelease={true}
            keepEdits={preview.localEdits.discard.length > 0}
          />
        )
      }
      onClose={onCancel}
    >
      {report !== null ? null : preview === null ? (
        isLoading ? (
          <StatusLine>{LOADING_PREVIEW}</StatusLine>
        ) : null
      ) : noContentChanges ? (
        <div>
          <StatusBadge
            reading={reading(NO_CONTENT_CHANGES, "neutral")}
            busy={false}
          />
        </div>
      ) : null}
    </Dialog>
  );
}

function Folds({
  preview,
  unchanged,
  newInRelease,
  keepEdits,
}: {
  preview: UpdatePreview;
  unchanged: readonly string[];
  newInRelease: boolean;
  keepEdits: boolean;
}) {
  const added = newInRelease ? preview.newInRelease : [];
  if (unchanged.length === 0 && added.length === 0 && !keepEdits) return null;
  return (
    <div className="flex flex-col gap-inline">
      {unchanged.length > 0 ? (
        <DialogFold
          label={UNCHANGED}
          count={unchanged.length}
          note={null}
          items={unchanged.map((name) => ({ name, url: null }))}
        />
      ) : null}
      {added.length > 0 ? (
        <DialogFold
          label={NEW_IN_THIS_RELEASE}
          count={added.length}
          note={NOT_ADDED}
          items={added}
        />
      ) : null}
      {keepEdits ? (
        <p className="m-0 text-gray-11 text-meta">{KEEP_WORK_BY_IMPORTING}</p>
      ) : null}
    </div>
  );
}
