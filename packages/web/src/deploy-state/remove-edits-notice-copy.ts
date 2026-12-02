import { HttpError } from "../api/http";
import {
  IMPORT_LOCAL_EDITS,
  REMOVE_SKILL,
  UPDATE_TARGET,
} from "../ui/control-labels";
import type { NoticeCopy } from "../ui/notice";
import {
  type Copy,
  machine,
  machineList,
  namedList,
  phrase,
} from "../ui/phrase";

const REDEPLOYS =
  "Removing a skill also redeploys existing skills. This would overwrite the edits.";

const importStep = (skills: "skill" | "skills") =>
  `Select ${IMPORT_LOCAL_EDITS} to import the updated ${skills} into the Harness. Then create a new release and select ${UPDATE_TARGET} and remove the skill.`;

export const KEPT_EDITS_BODY = {
  message: `Nothing was removed, because other skills on this target have local edits. ${REDEPLOYS}`,
  detail: importStep("skills"),
};

export const KEPT_EDITS_NEXT_STEP = `Other skills have local edits. ${REDEPLOYS} On the Deploy-state screen, select ${IMPORT_LOCAL_EDITS} to import the updated skills into the Harness. Then create a new release and select ${UPDATE_TARGET} and remove the skill.`;

type KeptCopy = { name: string; folders: readonly string[] };

export function withRemoveEdits(
  notice: NoticeCopy,
  error: unknown,
): NoticeCopy {
  const kept = keptCopiesOf(error);
  if (kept.length > 0) {
    return { ...notice, ...keptEditsBody(kept) };
  }
  const folders = editedFolders(error, "folders");
  const notWritten = editedFolders(error, "notWritten");
  const former = editedFolders(error, "former");
  const detail =
    former.length === 0
      ? notWritten.length === 0
        ? undefined
        : notWrittenEditsStep(notWritten)
      : formerEditsStep(notWritten, former);
  return folders.length === 0
    ? notice
    : {
        ...notice,
        message: phrase`The skill wasn't removed. Its files in ${machineList(folders)} changed after deployment.`,
        ...(detail === undefined ? {} : { detail }),
      };
}

function keptEditsBody(kept: readonly KeptCopy[]): {
  message: Copy;
  detail: Copy;
} {
  const names = kept.map((copy) => copy.name);
  const one = names.length === 1;
  const folders = sharedFolders(kept);
  const where =
    folders.length === 0 ? phrase`` : phrase` in ${machineList(folders)}`;
  return {
    message: phrase`Nothing was removed, because ${namedList(names)} ${one ? "has" : "have"} local edits${where}. ${REDEPLOYS}`,
    detail: importStep(one ? "skill" : "skills"),
  };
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

function keptCopiesOf(error: unknown): KeptCopy[] {
  if (
    !(error instanceof HttpError) ||
    error.code !== "kept-diverged-from-lock" ||
    typeof error.body !== "object" ||
    error.body === null
  ) {
    return [];
  }
  const copies: unknown = Reflect.get(error.body, "blockingCopies");
  return Array.isArray(copies) ? copies.filter(isKeptCopy) : [];
}

function isKeptCopy(value: unknown): value is KeptCopy {
  if (typeof value !== "object" || value === null) {
    return false;
  }
  const name: unknown = Reflect.get(value, "name");
  const folders: unknown = Reflect.get(value, "folders");
  return (
    typeof name === "string" &&
    Array.isArray(folders) &&
    folders.every((folder) => typeof folder === "string")
  );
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
  field: "folders" | "notWritten" | "former",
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
