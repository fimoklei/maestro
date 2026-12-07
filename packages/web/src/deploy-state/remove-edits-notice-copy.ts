import type { KeptUnverifiedCopy } from "@maestro/core";
import { HttpError } from "../api/http";
import {
  DEPLOY_SKILL,
  IMPORT_LOCAL_EDITS,
  REMOVE_SKILL,
} from "../ui/control-labels";
import type { NoticeContent } from "../ui/notice";
import {
  type Copy,
  machine,
  machineList,
  named,
  namedList,
  phrase,
} from "../ui/phrase";

const ALSO_REDEPLOYS = "Removing a skill also redeploys existing skills.";

export const OTHER_SKILLS_EDITED = "Other skills have local edits";
export const RESTORE_RELEASED_FILES_STEP = `First select ${DEPLOY_SKILL} to restore the released files.`;
export const OTHER_SKILLS_EDITED_STEP = `Removing would overwrite their edits. On Deploy-state, select ${IMPORT_LOCAL_EDITS} first.`;
export const PINNED_EDITS_STEP =
  "Save your changes, then restore the deployed files in your clone.";

type KeptCopy = KeptUnverifiedCopy;

export const keptUnverifiedLabel = (count: number): string =>
  count === 1
    ? "Overwrites an unverified skill"
    : `Overwrites ${count} unverified skills`;

export function keptUnverifiedNotice(
  kept: readonly KeptCopy[],
): Omit<NoticeContent, "level" | "action"> {
  const one = kept.length === 1;
  const copies = kept.reduce(
    (count, copy) => count + Math.max(copy.folders.length, 1),
    0,
  );
  const ownFolders = kept[0]?.folders.length ?? 0;
  const lost = !one
    ? "their copies"
    : ownFolders === 0
      ? "its copy"
      : ownFolders === 1
        ? "that copy"
        : "those copies";
  const label = keptUnverifiedLabel(kept.length);
  const detail =
    copies === 1
      ? "Maestro holds no record of this copy's deployed files. To keep any edits, copy its folder elsewhere before you remove the skill."
      : "Maestro holds no record of these copies' deployed files. To keep any edits, copy their folders elsewhere before you remove the skill.";
  const anyFolders = kept.some((copy) => copy.folders.length > 0);
  const folders = sharedFolders(kept);
  if (anyFolders && folders.length === 0) {
    return {
      label,
      message: `${ALSO_REDEPLOYS} These skills are unverified, so any edits in their copies will be lost:`,
      detail,
      items: kept.map(
        (copy) => phrase`${named(copy.name)} in ${machineList(copy.folders)}`,
      ),
    };
  }
  const where =
    folders.length === 0 ? phrase`` : phrase` in ${machineList(folders)}`;
  return {
    label,
    message: phrase`${ALSO_REDEPLOYS} ${namedList(kept.map((copy) => copy.name))} ${one ? "is" : "are"} unverified${where}, so any edits in ${lost} will be lost.`,
    detail,
  };
}

export function unwrittenFoldersStep(error: unknown): Copy | null {
  const notWritten = editedFolders(error, "notWritten");
  const former = editedFolders(error, "former");
  if (former.length > 0) {
    return formerEditsStep(notWritten, former);
  }
  return notWritten.length === 0 ? null : notWrittenEditsStep(notWritten);
}

function sharedFolders(kept: readonly KeptCopy[]): readonly string[] {
  const [first, ...rest] = kept;
  if (first === undefined) {
    return [];
  }
  const same = rest.every(
    (copy) =>
      copy.folders.length === first.folders.length &&
      copy.folders.every((folder) => first.folders.includes(folder)),
  );
  return same ? first.folders : [];
}

const notWrittenEditsStep = (folders: readonly string[]): Copy =>
  folders.length === 1
    ? phrase`Global doesn't write to ${machineList(folders)} because its tool isn't detected. Delete the copy yourself. Then select ${REMOVE_SKILL} again.`
    : phrase`Global doesn't write to ${machineList(folders)} because their tools aren't detected. Delete the copies yourself. Then select ${REMOVE_SKILL} again.`;

const formerEditsStep = (
  notWritten: readonly string[],
  former: readonly string[],
): Copy => {
  const formerCause = phrase`${machineList(former)} because ${machine("CLAUDE_CONFIG_DIR")} changed`;
  if (notWritten.length > 0) {
    const toolCause =
      notWritten.length === 1
        ? "because its tool isn't detected"
        : "because their tools aren't detected";
    return phrase`Global doesn't write to ${machineList(notWritten)} ${toolCause}, or to ${formerCause}. Delete the copies yourself, or move them out of these folders to keep your edits. Then select ${REMOVE_SKILL} again.`;
  }
  return former.length === 1
    ? phrase`Global doesn't write to ${formerCause}. Delete the copy yourself, or move it out of the folder to keep your edits. Then select ${REMOVE_SKILL} again.`
    : phrase`Global doesn't write to ${formerCause}. Delete the copies yourself, or move them out of these folders to keep your edits. Then select ${REMOVE_SKILL} again.`;
};

const EDITED_COPY_REFUSALS: readonly string[] = [
  "deployed-diverged-from-lock",
  "deployed-diverged-pinned-per-skill",
];

function editedFolders(
  error: unknown,
  field: "notWritten" | "former",
): string[] {
  if (
    !(error instanceof HttpError) ||
    !EDITED_COPY_REFUSALS.includes(error.code ?? "") ||
    typeof error.body !== "object" ||
    error.body === null ||
    !(field in error.body)
  ) {
    return [];
  }
  const folders: unknown = Reflect.get(error.body, field);
  return Array.isArray(folders) &&
    folders.every((folder) => typeof folder === "string")
    ? folders
    : [];
}
