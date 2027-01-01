import type { ImportPromptsError } from "@maestro/core";
import { describe, it } from "vitest";
import { type CopyExample, expectCopyCatalogue } from "../copy-catalogue";
import {
  CHOOSE_FILES_FIRST,
  HELD_PROMPT_NAME,
  IMPORT_ANOTHER_PROMPT,
  IMPORT_PROMPTS_DESCRIPTION,
  importPromptsConfirm,
  importPromptsNotice,
  importPromptsReportHeading,
  NO_PROMPT_QUALIFIES,
  NOTHING_CHECKED,
  PROMPT_FILES_HINT,
  PROMPT_FILES_LABEL,
  PROMPT_SOURCE_LABEL,
  PROMPT_SOURCES,
  type PromptFileRefusal,
  promptFileProblem,
  REPLACE_HELD_PROMPT,
  REPLACE_OR_RENAME,
} from "./import-prompts-copy";
import { codes, refusalExamples } from "./server-codes-fixture";

const BATCH_ERRORS = codes<ImportPromptsError>({
  "not-configured": true,
  "destination-unsafe": true,
  "destination-unreadable": true,
  "import-in-progress": true,
});

const REFUSALS = codes<PromptFileRefusal>({
  "not-text": true,
  "empty-name": true,
  "invalid-name": true,
  "same-name": true,
  "empty-description": true,
  "multiline-description": true,
  "long-description": true,
  "empty-text": true,
  "long-text": true,
  "prompt-taken": true,
  "destination-unsafe": true,
  "destination-unreadable": true,
  "write-failed": true,
});

const CATALOGUE: readonly CopyExample[] = [
  ["Import prompts description", IMPORT_PROMPTS_DESCRIPTION],
  ["Prompt source switch", PROMPT_SOURCE_LABEL],
  ...PROMPT_SOURCES.map(
    ({ value, label }): CopyExample => [`Prompt source · ${value}`, label],
  ),
  ["Prompt files label", PROMPT_FILES_LABEL],
  ["Prompt files hint", PROMPT_FILES_HINT],
  ["Confirm · nothing checked", importPromptsConfirm(0)],
  ["Confirm · one prompt", importPromptsConfirm(1)],
  ["Confirm · several prompts", importPromptsConfirm(2)],
  ["Confirm blocked · no files chosen", CHOOSE_FILES_FIRST],
  ["Confirm blocked · no prompt qualifies", NO_PROMPT_QUALIFIES],
  ["Confirm blocked · nothing checked", NOTHING_CHECKED],
  ["Confirm blocked · name taken", REPLACE_OR_RENAME],
  ["Replace the held prompt", REPLACE_HELD_PROMPT],
  ["Held prompt name", HELD_PROMPT_NAME],
  ...REFUSALS.map(
    (refusal): CopyExample => [
      `Prompt file refused · ${refusal}`,
      promptFileProblem(refusal),
    ],
  ),
  ["Report heading · one prompt", importPromptsReportHeading(1, 1)],
  ["Report heading · several prompts", importPromptsReportHeading(2, 3)],
  ["Report · import again", IMPORT_ANOTHER_PROMPT],
  ...refusalExamples("Import refused", importPromptsNotice, BATCH_ERRORS),
];

describe("import prompts copy", () => {
  it("renders every variant as its catalogue lists it", async () => {
    await expectCopyCatalogue(CATALOGUE);
  });
});
