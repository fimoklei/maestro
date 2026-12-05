// Every word the Update target control and its preview show.

import type { CopyConsentRow, ReportSkillState } from "@maestro/core";
import { IMPORT_LOCAL_EDITS, UPDATE_TARGET } from "../ui/control-labels";
import {
  type Copy,
  machine,
  machineList,
  type Phrase,
  phrase,
} from "../ui/phrase";
import { joinNames } from "./join-names";
import { toolDisplayName } from "./tool-presentation";

export const CHECK_EVERY_BOX = "Check every box.";

export const updateDialogTitle = (target: string): string => `Update ${target}`;

function countingSentence(counts: {
  changed: number;
  removed: number;
  unchanged: number;
}): string {
  const skills = counts.changed === 1 ? "skill" : "skills";
  return `Updates ${counts.changed} ${skills}, removes ${counts.removed}, leaves ${counts.unchanged} unchanged.`;
}

export function updateDescription({
  counts,
  from,
  to,
  writesTo,
  notDetected,
}: {
  counts: { changed: number; removed: number; unchanged: number };
  from: string;
  to: string;
  writesTo: readonly string[] | null;
  notDetected: readonly string[];
}): Phrase {
  const move = phrase`${countingSentence(counts)} Release ${machine(from)} → ${machine(to)}.`;
  const writes =
    writesTo === null || writesTo.length === 0
      ? move
      : phrase`${move} Writes to ${machineList(writesTo)}.`;
  if (notDetected.length === 0) return writes;
  const verb = notDetected.length === 1 ? "isn't" : "aren't";
  return phrase`${writes} ${joinNames(notDetected)} ${verb} detected.`;
}

// The fixed order the dialog renders; Unchanged and New in this release are folded.
const SECTION_HEADINGS = [
  "Added by this deploy",
  "Changed",
  "Removed by this release",
  "Unchanged",
  "New in this release",
] as const;

export const [
  ADDED_BY_THIS_DEPLOY,
  CHANGED,
  REMOVED_BY_THIS_RELEASE,
  UNCHANGED,
  NEW_IN_THIS_RELEASE,
] = SECTION_HEADINGS;

export const foldedHeading = (heading: string, count: number): string =>
  `${heading} (${count})`;

export const NOT_ADDED = "not added";

// Maestro's own reading from content hashes, never apm's.
export const NO_CONTENT_CHANGES = "No content changes";

export const BECOMES_EMPTY =
  "This release removes every selected skill. The target will become Empty.";

export const DISCARD_LOCAL_EDITS = "Discard local edits";
const OVERWRITE_UNVERIFIED = "Overwrite unverified copy";

export const KEEP_WORK_BY_IMPORTING = `To keep the edits instead, cancel this update and select ${IMPORT_LOCAL_EDITS}.`;

export type ConsentKind = "discard" | "unverified";

export const consentPlace = (
  row: CopyConsentRow,
  folders: readonly { path: string; tool: string }[] | null,
): string | null => {
  const folder = folders?.find((held) => held.tool === row.tool);
  if (folder !== undefined) return folder.path;
  return row.tool === null ? null : toolDisplayName(row.tool);
};

export const consentLabel = (
  kind: ConsentKind,
  place: string | null,
): string => {
  const action =
    kind === "discard" ? DISCARD_LOCAL_EDITS : OVERWRITE_UNVERIFIED;
  return place === null ? action : `${action} in ${place}`;
};

export const consentSentence = (kind: ConsentKind, release: string): Copy =>
  kind === "discard"
    ? phrase`Replaces the edits with release ${machine(release)}.`
    : "Maestro couldn't verify this copy.";

export const consentRowName = (row: CopyConsentRow): string =>
  row.tool === null ? row.name : `${row.name} in ${toolDisplayName(row.tool)}`;

export const LOADING_PREVIEW = "Loading the update preview…";

type OutcomeVerdict = "landed" | "failed" | "unconfirmed";

export function outcomeHeading(to: string, verdict: OutcomeVerdict): string {
  if (verdict === "landed") {
    return `Updated to ${to}`;
  }
  return verdict === "failed"
    ? `Not every skill reached ${to}`
    : `Maestro couldn't confirm every skill reached ${to}`;
}

export const RETRY_UPDATE = "Retry update";

export const RETRY_UPDATE_STEP = "Retry the update to run it again.";

export const UPDATE_AGAIN = `then select ${UPDATE_TARGET} again.`;

export type UnlandedState = Extract<
  ReportSkillState,
  "not-updated" | "missing" | "not-removed" | "not-confirmed"
>;

// From what was read back, never from apm's own words. A landed row needs no
// sentence beyond the release it reached.
export function outcomeDetail(
  state: UnlandedState,
  releases: { from: string; to: string },
  retry: boolean,
): Copy {
  if (state === "not-confirmed") {
    return "Maestro couldn't read this skill back. Check its state on the Deploy-state screen.";
  }
  const fact = {
    "not-updated": phrase`Still at ${machine(releases.from)}.`,
    missing: "Not deployed.",
    "not-removed": phrase`Still deployed, though ${machine(releases.to)} drops it.`,
  }[state];
  return phrase`${fact} ${retry ? RETRY_UPDATE_STEP : `Check the target on the Deploy-state screen, ${UPDATE_AGAIN}`}`;
}

export const UPDATE_INCOMPLETE = "Update incomplete";

export const UPDATE_INCOMPLETE_REASON = "The update is incomplete.";
export const UPDATE_INCOMPLETE_SENTENCE = `${UPDATE_INCOMPLETE_REASON} Select ${RETRY_UPDATE} to run the same release again.`;
