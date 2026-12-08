import { HARNESS_BUSY } from "../ui/busy-copy";
// Every word the Import local edits control and its dialog show.

import type { LocalEditsError } from "@maestro/core";
import { HttpError } from "../api/http";
import { PROPOSE_CHANGES } from "../harness/propose-batch-copy";
import { CHANGE_LOCATION_STEP } from "../settings/settings-copy";
import {
  IMPORT_LOCAL_EDITS,
  IMPORT_SKILLS,
  rereadLabel,
  UPDATE_TARGET,
} from "../ui/control-labels";
import { CLOSE } from "../ui/dialog-copy";
import type { NoticeContent } from "../ui/notice";
import { type NoticeTable, noticeFromTable } from "../ui/notice-table";
import { machine, named, type Phrase, phrase } from "../ui/phrase";
import { LIST_TOKENS } from "../ui/status-family";
import { REGISTER_STEP } from "./deploy-state-copy";
import { REASON } from "./reason-copy";
import { DISCARD_LOCAL_EDITS } from "./update-target-copy";

export const IMPORT_LOCAL_EDITS_DESCRIPTION =
  "Copies the edits into your clone, under Pending proposal.";

export const importLocalEditsTitle = (target: string): string =>
  `${IMPORT_LOCAL_EDITS} from ${target}`;

export const canBeImportedLegend = (count: number): string =>
  `Can be imported · ${count}`;

export const cannotBeImportedLegend = (count: number): string =>
  `${LIST_TOKENS.failed.glyph} Can't be imported · ${count}`;

export const ALREADY_IN_HARNESS = "Already in the Harness";

export const alreadyInHarnessLegend = (count: number): string =>
  `${LIST_TOKENS.attention.glyph} ${ALREADY_IN_HARNESS} · ${count}`;

/** After the name of a row whose import replaces what the Harness holds under that name. */
export const REPLACES_LINE = "Replaces the one in the Harness";

export const ownChangeLegend = (count: number): string =>
  `${LIST_TOKENS.attention.glyph} Replaces a change not yet proposed · ${count}`;

export const OWN_CHANGE_LINE = "Replaces your change under Pending proposal";

export const ownChangeUndoesLine = (release: string): Phrase =>
  phrase`${OWN_CHANGE_LINE}. Also undoes newer Harness changes since release ${machine(release)}.`;

export const copiesDifferLegend = (count: number): string =>
  `${LIST_TOKENS.attention.glyph} Copies differ · ${count}`;

export const COPIES_DIFFER_LINE = "Select a copy to import.";
export const COPY_TO_IMPORT = "Copy to import";
export const MERGE_COPIES_LINE = `To keep all edits, merge them into one folder yourself. Then cancel, select ${rereadLabel("Deploy-state")} and select ${IMPORT_LOCAL_EDITS} again.`;
export const UNSELECTED_COPIES_LINE = `Copies you don't select stay as they are. ${UPDATE_TARGET} replaces them only if you check ${DISCARD_LOCAL_EDITS}.`;
export const SELECT_A_COPY = "Select a copy.";

export const NO_SKILL_QUALIFIES = "You can't import any of these skills.";
export const NOTHING_CHECKED = "Check at least one skill.";

export const NO_LOCAL_EDITS = "No local edits";

export const noLocalEditsLine = (target: string): Phrase =>
  phrase`No skill on ${named(target)} changed after deployment.`;

export const undoesNewerLegend = (count: number): string =>
  `${LIST_TOKENS.attention.glyph} Undoes newer Harness changes · ${count}`;

export const undoesNewerLine = (release: string): Phrase =>
  phrase`Deployed from release ${machine(release)}.`;

// `undoing` counts the checked skills that undo newer Harness changes.
export const importConfirmLabel = (count: number, undoing: number): string => {
  if (count === 0) return IMPORT_SKILLS;
  const label = count === 1 ? "Import skill" : `Import ${count} skills`;
  return undoing === 0
    ? label
    : `${label} · ${undoing} ${undoing === 1 ? "undoes" : "undo"} newer changes`;
};

export const importReportHeading = (landed: number, asked: number): string =>
  `Imported ${landed} of ${asked} ${asked === 1 ? "skill" : "skills"}`;

export const NOT_IMPORTED = "Not imported";
export const IMPORTED = "Imported";
// Shared by every import that lands rows under Pending proposal.
const importedNextStep = (landed: number) =>
  `On the Harness screen, check ${landed === 1 ? "it" : "them"} under Pending proposal, then select ${PROPOSE_CHANGES}.`;

export const importReportDescription = (
  heading: string,
  landed: number,
): string =>
  landed === 0 ? `${heading}.` : `${heading}. ${importedNextStep(landed)}`;

const NOT_CHECKED = {
  label: "Local edits not checked",
  message: `Nothing was imported. Select ${CLOSE}, then select ${IMPORT_LOCAL_EDITS} again.`,
};

export const NOT_CONFIRMED = {
  label: "Import not confirmed",
  message: `The Maestro server didn't respond, so some skills may have landed. Select ${CLOSE}, then check the Harness screen.`,
};

// Headings shared with the other surfaces that meet the same block.
const LOCAL_EDITS_ERRORS: NoticeTable<LocalEditsError> = {
  "not-configured": {
    level: "error",
    label: "No Harness connected",
    message: `${CHANGE_LOCATION_STEP}, then select ${IMPORT_LOCAL_EDITS} again.`,
  },
  "repo-not-registered": {
    level: "error",
    label: "Repository not registered",
    message: `${REGISTER_STEP}, then select ${IMPORT_LOCAL_EDITS} again.`,
  },
  "unfinished-operation": {
    level: "error",
    label: REASON["operation-unfinished"],
    message: `An earlier change on this target didn't finish. Finish it on the Deploy-state screen, then select ${IMPORT_LOCAL_EDITS} again.`,
  },
  "target-unreadable": {
    level: "error",
    label: REASON["lockfile-malformed"],
    message: `Nothing was imported. Repair or delete apm.lock.yaml in the target, then select ${IMPORT_LOCAL_EDITS} again.`,
  },
  "import-in-progress": {
    level: "error",
    label: HARNESS_BUSY,
    message: `Wait for that change to finish, then select ${IMPORT_LOCAL_EDITS} again.`,
  },
};

export function localEditsCheckNotice(error: unknown): NoticeContent | null {
  return noticeFromTable(LOCAL_EDITS_ERRORS, error, NOT_CHECKED);
}

// A refused run imported nothing; an unanswered one may have landed some.
export function localEditsImportNotice(error: unknown): NoticeContent | null {
  return noticeFromTable(
    LOCAL_EDITS_ERRORS,
    error,
    error instanceof HttpError ? NOT_CHECKED : NOT_CONFIRMED,
  );
}
