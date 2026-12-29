// Every word the Update target control and its preview show.

import type { CopyConsentRow, ReportSkillState } from "@maestro/core";
import { IMPORT_LOCAL_EDITS, UPDATE_TARGET } from "../ui/control-labels";
import type { Problem } from "../ui/notice";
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

const skills = (count: number) => (count === 1 ? "skill" : "skills");

function changeClause({
  changed,
  removed,
}: {
  changed: number;
  removed: number;
}): string | null {
  if (changed > 0 && removed > 0)
    return `Updates ${changed} ${skills(changed)} and removes ${removed}`;
  if (changed > 0) return `Updates ${changed} ${skills(changed)}`;
  if (removed > 0) return `Removes ${removed} ${skills(removed)}`;
  return null;
}

export function updateDescription({
  counts,
  from,
  to,
  writesTo,
  notDetected,
  becomesEmpty,
}: {
  counts: { changed: number; removed: number; unchanged: number };
  from: string;
  to: string;
  writesTo: readonly string[] | null;
  notDetected: readonly string[];
  becomesEmpty: boolean;
}): Phrase {
  const clause = changeClause(counts);
  const move =
    clause === null
      ? phrase`Moves from release ${machine(from)} to ${machine(to)}.`
      : phrase`${clause}, from release ${machine(from)} to ${machine(to)}.`;
  if (becomesEmpty) return phrase`${move} ${BECOMES_EMPTY}`;
  const verb = notDetected.length === 1 ? "isn't" : "aren't";
  if (writesTo === null || writesTo.length === 0)
    return notDetected.length === 0
      ? move
      : phrase`${move} ${joinNames(notDetected)} ${verb} detected.`;
  return notDetected.length === 0
    ? phrase`${move} Writes to ${machineList(writesTo)}.`
    : phrase`${move} Writes to ${machineList(writesTo)} only, because ${joinNames(notDetected)} ${verb} detected.`;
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

export const NOT_ADDED = "not added";

// Maestro's own reading from content hashes, never apm's.
export const NO_CONTENT_CHANGES = "No content changes";

const BECOMES_EMPTY = "The target will become Empty.";

export const DISCARD_LOCAL_EDITS = "Discard local edits";
const OVERWRITE_UNVERIFIED = "Overwrite unverified copy";

export const KEEP_WORK_BY_IMPORTING = `To keep the edits instead, cancel this update and select ${IMPORT_LOCAL_EDITS}.`;

export type ConsentKind = "discard" | "unverified";

export const consentPlace = (
  row: CopyConsentRow,
  folders: readonly { path: string; tool: string }[] | null,
): Copy | null => {
  const folder = folders?.find((held) => held.tool === row.tool);
  if (folder !== undefined) return phrase`${machine(folder.path)}`;
  return row.tool === null ? null : toolDisplayName(row.tool);
};

export const consentLabel = (kind: ConsentKind, place: Copy | null): Copy => {
  const action =
    kind === "discard" ? DISCARD_LOCAL_EDITS : OVERWRITE_UNVERIFIED;
  return place === null ? action : phrase`${action} in ${place}`;
};

export const consentSentence = (kind: ConsentKind, release: string): Copy =>
  kind === "discard"
    ? phrase`Replaces the edits with release ${machine(release)}.`
    : "Maestro couldn't verify this copy.";

export const outcomeRowName = (name: string, place: Copy | null): Copy =>
  place === null ? name : phrase`${name} in ${place}`;

export const LOADING_PREVIEW = "Loading the update preview…";

type OutcomeVerdict = "landed" | "failed" | "unconfirmed";

export function outcomeDescription(
  to: string,
  verdict: OutcomeVerdict,
): string {
  if (verdict === "landed") {
    return `Updated to ${to}.`;
  }
  return verdict === "failed"
    ? `Not every skill reached ${to}.`
    : `Maestro couldn't confirm every skill reached ${to}.`;
}

export const RETRY_UPDATE = "Retry update";

const RETRY_UPDATE_STEP = `Select ${RETRY_UPDATE} to run the update again.`;

export const CHECK_THE_TARGET = "Check the target on the Deploy-state screen";
export const CHECK_ITS_STATE = "Check its state on the Deploy-state screen.";
export const CHECK_THEIR_STATE =
  "Check their state on the Deploy-state screen.";

export const UPDATE_AGAIN = `then select ${UPDATE_TARGET} again.`;

export type UnlandedState = Extract<
  ReportSkillState,
  "not-updated" | "missing" | "not-removed" | "not-confirmed"
>;

export const UNLANDED_LABELS: Record<UnlandedState, string> = {
  "not-updated": "Not updated",
  missing: "Missing",
  "not-removed": "Not removed",
  "not-confirmed": "Not confirmed",
};

export const isUnlanded = <Skill extends { state: ReportSkillState }>(
  skill: Skill,
): skill is Skill & { state: UnlandedState } =>
  Object.hasOwn(UNLANDED_LABELS, skill.state);

export function outcomeProblem({
  state,
  stillAt,
  release,
  retry,
  count,
}: {
  state: UnlandedState;
  stillAt: string | null;
  release: string;
  retry: boolean;
  count: number;
}): Problem {
  const label = UNLANDED_LABELS[state];
  const one = count === 1;
  if (state === "not-confirmed") {
    return {
      tone: "attention",
      label,
      message: one ? CHECK_ITS_STATE : CHECK_THEIR_STATE,
      detail: `Maestro couldn't confirm the state of ${one ? "this skill" : "these skills"}.`,
    };
  }
  return {
    tone: "failed",
    label,
    message: retry ? RETRY_UPDATE_STEP : `${CHECK_THE_TARGET}, ${UPDATE_AGAIN}`,
    detail: {
      "not-updated":
        stillAt === null ? undefined : phrase`Still at ${machine(stillAt)}.`,
      missing: undefined,
      "not-removed": phrase`Still deployed, though ${machine(release)} drops ${one ? "it" : "them"}.`,
    }[state],
  };
}

export const UPDATE_INCOMPLETE = "Update incomplete";

export const UPDATE_INCOMPLETE_REASON = "The update is incomplete.";
export const UPDATE_INCOMPLETE_SENTENCE = `${UPDATE_INCOMPLETE_REASON} Select ${RETRY_UPDATE} to run the same release again.`;
