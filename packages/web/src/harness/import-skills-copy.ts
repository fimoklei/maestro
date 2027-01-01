// Every word Import skills shows.

import type {
  ImportSkillError,
  ImportSkillsError,
  LocalEditsRefusal,
  SkillsFolderBlocker,
} from "@maestro/core";
import { HttpError } from "../api/http";
import {
  ALREADY_IN_HARNESS,
  NOT_CONFIRMED,
} from "../deploy-state/import-local-edits-copy";
import { CHANGE_LOCATION_STEP } from "../settings/settings-copy";
import { HARNESS_BUSY } from "../ui/busy-copy";
import { IMPORT_SKILLS } from "../ui/control-labels";
import type { NoticeContent, NoticeCopy, Problem } from "../ui/notice";
import { type NoticeTable, noticeFromTable } from "../ui/notice-table";
import { localEditsProblem, NOTHING_TO_IMPORT } from "./import-notice-copy";
import { harnessHeadings } from "./notice-copy";

export const IMPORT_SKILLS_DESCRIPTION =
  "Copies the skills into your clone, under Pending proposal.";
export const IMPORT_SKILLS_HINT =
  "Choose a skill folder, or a folder of skill folders.";
export const IMPORT_SKILLS_PLACEHOLDER = "/path/to/skills";
export const SKILLS_FOLDER_MISSING =
  "Enter the absolute path of the folder that contains your skills.";
export const READING_FOLDER = "Reading the folder…";

export const NO_SKILL_FOLDERS: NoticeCopy = {
  label: "No skills in this folder",
  message: `A skill folder holds a SKILL.md. ${IMPORT_SKILLS_HINT}`,
};

export const IMPORT_ANOTHER_SKILL = "Import another skill";

const AGAIN = `then select ${IMPORT_SKILLS} again.`;

// Why the chosen folder itself lists nothing, beside Folder path.
const FOLDER_BLOCKERS: Record<SkillsFolderBlocker, NoticeContent> = {
  "source-unreadable": {
    level: "error",
    label: "Couldn't read the folder",
    message:
      "Nothing was copied. Make the folder readable, then select it again.",
  },
  "outside-root": {
    level: "error",
    label: "Folder out of reach",
    message: "Choose a folder inside your home folder.",
    detail: "Maestro reads inside the home folder only.",
  },
  "deployed-copy": {
    level: "error",
    label: "Copy from another Harness",
    message: "Choose a folder that isn't a copy deployed by another Harness.",
    detail: "Maestro can update only copies deployed by the connected Harness.",
  },
  "origin-unproven": {
    level: "error",
    label: "Origin not recorded",
    message: "Copy the skill's files into your clone yourself.",
    detail: "The deployment record doesn't name this copy's Harness.",
  },
};

const sharedHeading = (refusal: LocalEditsRefusal): string =>
  localEditsProblem(refusal).label;

// A row's reason and its next step, under its name. "The folder" is the row's
// own; "select the folder again" means the one in Folder path, which lists the
// rows anew.
const REFUSAL: Record<ImportSkillError, NoticeCopy> = {
  "source-unreadable": {
    label: FOLDER_BLOCKERS["source-unreadable"].label,
    message: "Make the folder readable, then select the folder again.",
  },
  "outside-root": {
    label: sharedHeading("outside-root"),
    message:
      "Move the skill into your home folder, then select the folder again.",
    detail: "The folder links outside your home folder.",
  },
  "deployed-copy": {
    label: sharedHeading("deployed-copy"),
    message: "Import the skill from that Harness's clone instead.",
  },
  "origin-unproven": {
    label: sharedHeading("origin-unproven"),
    message: "Copy the skill's files into your clone yourself.",
    detail: FOLDER_BLOCKERS["origin-unproven"].detail,
  },
  "missing-manifest": {
    label: sharedHeading("missing-manifest"),
    message: "Add a SKILL.md, then select the folder again.",
  },
  "invalid-frontmatter": {
    label: sharedHeading("invalid-frontmatter"),
    message: "Fix the SKILL.md frontmatter, then select the folder again.",
  },
  "empty-description": {
    label: sharedHeading("empty-description"),
    message:
      "Fill in the description in SKILL.md, then select the folder again.",
  },
  "invalid-name": {
    label: sharedHeading("invalid-name"),
    message:
      "Give the folder a name like code-review, then select the folder again.",
    detail: "Maestro can't make a skill name from this folder name.",
  },
  // A held skill is listed apart, so this reaches only the Report: the name
  // was taken after the scan.
  "name-taken": {
    label: sharedHeading("name-taken"),
    message: `To replace the skill, select ${IMPORT_SKILLS} again. Choose the folder, then check it under ${ALREADY_IN_HARNESS}.`,
    detail: "The Harness already contains a skill with the same name.",
  },
  "destination-exists": {
    label: sharedHeading("destination-exists"),
    message: "Rename this folder, then select the folder again.",
    detail: "The Harness already contains a folder with the same name.",
  },
  "not-found": {
    label: "Folder not found",
    message: `Select ${IMPORT_SKILLS} again to choose the folder.`,
    detail: "The folder was moved or deleted before Maestro could copy it.",
  },
  "not-a-directory": {
    label: "No longer a folder",
    message: `Select ${IMPORT_SKILLS} again to choose the folder.`,
  },
  "source-changed": {
    label: sharedHeading("source-changed"),
    message: `Wait for the change to finish, ${AGAIN}`,
  },
  "unsafe-link": {
    label: sharedHeading("unsafe-link"),
    message: `Replace the symbolic link in the skill folder with a real file, ${AGAIN}`,
  },
  "hard-linked-file": {
    label: sharedHeading("hard-linked-file"),
    message: `Replace the hard-linked file in the skill folder with a plain copy, ${AGAIN}`,
  },
  "special-file": {
    label: sharedHeading("special-file"),
    message: `Take the special file out of the skill folder, ${AGAIN}`,
  },
  "too-many-files": {
    label: sharedHeading("too-many-files"),
    message: `Remove the files the skill doesn't need, ${AGAIN}`,
  },
  "too-large": {
    label: sharedHeading("too-large"),
    message: `Remove the files the skill doesn't need, ${AGAIN}`,
  },
  "copy-failed": {
    label: sharedHeading("copy-failed"),
    message: `Free up disk space, ${AGAIN}`,
  },
  "destination-unsafe": {
    label: sharedHeading("destination-unsafe"),
    message: `Make the skills folder in your clone a real folder, ${AGAIN}`,
    detail: "The skills folder links outside the clone.",
  },
  // The guards a replace of a held skill passes; they show in the checklist
  // and in the Report alike.
  "replaces-own-change": {
    label: sharedHeading("replaces-own-change"),
    message: `Importing would replace your change under Pending proposal. To replace it, select ${IMPORT_SKILLS} again.`,
  },
  "nothing-to-carry-back": {
    label: NOTHING_TO_IMPORT,
    message: "This folder already matches the skill in the Harness.",
  },
  "not-configured": {
    label: sharedHeading("not-configured"),
    message: `${CHANGE_LOCATION_STEP}, ${AGAIN}`,
  },
};

export const skillFolderProblem = (refusal: ImportSkillError): Problem => ({
  tone: "failed",
  ...REFUSAL[refusal],
});

export const folderBlockerNotice = (
  blocker: SkillsFolderBlocker | null,
): NoticeContent | null => (blocker === null ? null : FOLDER_BLOCKERS[blocker]);

const ERRORS: NoticeTable<ImportSkillsError> = {
  "not-configured": {
    ...harnessHeadings["not-configured"],
    message: `${CHANGE_LOCATION_STEP}, ${AGAIN}`,
  },
  "import-in-progress": {
    level: "error",
    label: HARNESS_BUSY,
    message: `Wait for that change to finish, ${AGAIN}`,
  },
};

const NOT_READ: NoticeCopy = {
  label: "Couldn't read the folder",
  message: `The Maestro server didn't respond. Select ${IMPORT_SKILLS} to read the folder again.`,
};

export const importSkillsScanNotice = (error: unknown): NoticeContent | null =>
  noticeFromTable(ERRORS, error, NOT_READ);

// A refused request imported nothing; a server that broke or never answered
// may have landed some.
export const importSkillsNotice = (error: unknown): NoticeContent | null =>
  noticeFromTable(
    ERRORS,
    error,
    error instanceof HttpError && error.status < 500
      ? {
          label: "Skills not imported",
          message: `Nothing was imported. Select ${IMPORT_SKILLS} again.`,
        }
      : NOT_CONFIRMED,
  );
