// Every word the Import prompts dialog and its Report show.

import type { ImportPromptsError, PromptImportRefusal } from "@maestro/core";
import {
  ALREADY_IN_HARNESS,
  NOT_CONFIRMED,
} from "../deploy-state/import-local-edits-copy";
import { CHANGE_LOCATION_STEP } from "../settings/settings-copy";
import { HARNESS_BUSY } from "../ui/busy-copy";
import { IMPORT_PROMPTS } from "../ui/control-labels";
import { CLOSE } from "../ui/dialog-copy";
import type { NoticeContent, NoticeCopy, Problem } from "../ui/notice";
import { type NoticeTable, noticeFromTable } from "../ui/notice-table";
import { ITEM_WORDS } from "./item-words";
import {
  harnessHeadings,
  invalidNameHeading,
  LINK_IN_HARNESS,
} from "./notice-copy";
import { PROMPT_OVER_LIMIT } from "./prompt-copy";

export const IMPORT_PROMPTS_DESCRIPTION =
  "Adds the prompts to your clone, under Pending proposal.";

export const PROMPT_FILES_LABEL = "Prompt files";
export const PROMPT_FILES_HINT = "Use .md or .txt files of 100 KB or less.";
export const CHOOSE_FILES = "Choose files";

/** Where the prompts come from: the dialog's two sources. */
export type PromptSource = "files" | "paste";

/** The accessible name of the Choose files / Paste text switch. */
export const PROMPT_SOURCE_LABEL = "Prompt source";

export const PROMPT_SOURCES: readonly { value: PromptSource; label: string }[] =
  [
    { value: "paste", label: "Paste text" },
    { value: "files", label: CHOOSE_FILES },
  ];

/** The confirm: the checked count, live. */
export const importPromptsConfirm = (count: number): string =>
  count === 0
    ? IMPORT_PROMPTS
    : count === 1
      ? "Import prompt"
      : `Import ${count} prompts`;

export const CHOOSE_FILES_FIRST = "Choose files.";
export const NO_PROMPT_QUALIFIES = "You can't import any of these prompts.";
export const NOTHING_CHECKED = "Check at least one prompt.";
export const REPLACE_HELD_PROMPT = "Replace the prompt in the Harness";
export const HELD_PROMPT_NAME =
  "The Harness already contains a prompt with this name.";
export const REPLACE_OR_RENAME = "Change the name, or replace the prompt.";

/** Why a chosen file is not offered, or why the import refused it. */
export type PromptFileRefusal =
  | PromptImportRefusal
  // Read in the browser, before anything is sent.
  | "not-text"
  | "same-name";

const RENAME = "Rename the file, then select it again.";
const UNUSABLE_NAME = invalidNameHeading(ITEM_WORDS.prompt).label;
const INVALID_DESCRIPTION: NoticeCopy = {
  label: "Description not valid",
  message:
    "Keep the description to one line of 1,024 characters or less. Then select the file again.",
};
const NOT_WRITTEN: NoticeCopy = {
  label: "Couldn't write to the prompts folder",
  message: `Make the prompts folder writable, then select ${IMPORT_PROMPTS} again.`,
};

const REFUSALS: Record<PromptFileRefusal, NoticeCopy> = {
  "not-text": {
    label: "Not UTF-8 text",
    message:
      "Maestro reads only UTF-8 text. Save the file as UTF-8, then select it again.",
  },
  "empty-name": {
    label: UNUSABLE_NAME,
    message: `The file name has no letters or digits. ${RENAME}`,
  },
  "invalid-name": {
    label: UNUSABLE_NAME,
    message:
      "The file name can't become a prompt name. Use letters, digits and hyphens, up to 64 characters. Then select the file again.",
  },
  "same-name": {
    label: "Duplicate prompt name",
    message: `Another file has the same name. ${RENAME}`,
  },
  "empty-description": {
    label: "No description",
    message:
      "The file has no description in its front matter. Add one, then select the file again.",
  },
  "multiline-description": INVALID_DESCRIPTION,
  "long-description": INVALID_DESCRIPTION,
  "empty-text": {
    label: "No prompt text",
    message:
      "The file has no prompt text below its front matter. Add the text, then select the file again.",
  },
  "long-text": {
    label: PROMPT_OVER_LIMIT,
    message: "The file is over 100 KB. Shorten it, then select it again.",
  },
  // A held prompt is listed apart, so this reaches only the Report: the name
  // was taken after the check.
  "prompt-taken": {
    label: "Prompt name already taken",
    message: `The Harness already contains a prompt with this name. To replace it, select ${IMPORT_PROMPTS} again. Choose the file, then check it under ${ALREADY_IN_HARNESS}.`,
  },
  "destination-unsafe": {
    label: LINK_IN_HARNESS,
    message:
      "The prompt file in the Harness is a link. Replace the link with a real file, then import the prompt again.",
  },
  "destination-unreadable": NOT_WRITTEN,
  "write-failed": NOT_WRITTEN,
};

export const promptFileProblem = (refusal: PromptFileRefusal): Problem => ({
  tone: "failed",
  ...REFUSALS[refusal],
});

export const importPromptsReportHeading = (
  landed: number,
  asked: number,
): string =>
  `Imported ${landed} of ${asked} ${asked === 1 ? "prompt" : "prompts"}`;

const NOTHING = "Nothing was imported.";

const IMPORT_PROMPTS_ERRORS: NoticeTable<ImportPromptsError> = {
  "not-configured": {
    ...harnessHeadings["not-configured"],
    message: `${CHANGE_LOCATION_STEP}, then select ${IMPORT_PROMPTS} again.`,
  },
  "destination-unsafe": {
    level: "error",
    label: LINK_IN_HARNESS,
    message: `${NOTHING} Replace the link with a real folder, then select ${IMPORT_PROMPTS} again.`,
    detail: "The .maestro/prompts folder is a link.",
  },
  "destination-unreadable": {
    level: "error",
    label: "Couldn't read the prompts folder",
    message: `${NOTHING} Make the prompts folder readable, then select ${IMPORT_PROMPTS} again.`,
  },
  "import-in-progress": {
    level: "error",
    label: HARNESS_BUSY,
    message: `${NOTHING} Wait for that change to finish, then select ${IMPORT_PROMPTS} again.`,
    detail: "Maestro changes one Harness at a time.",
  },
};

/** The whole batch refused, or no answer; the chosen files stay listed. */
export const importPromptsNotice = (error: unknown): NoticeContent | null =>
  noticeFromTable(IMPORT_PROMPTS_ERRORS, error, {
    label: NOT_CONFIRMED.label,
    message: `The Maestro server didn't respond, so some prompts may already be imported. Select ${CLOSE}, then check the Harness screen.`,
  });
