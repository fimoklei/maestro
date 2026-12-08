import { describe, expect, it } from "vitest";
import { HttpError } from "../api/http";
import {
  HELD_PROMPT_NAME,
  IMPORT_PROMPTS_DESCRIPTION,
  importPromptsConfirm,
  importPromptsNotice,
  importPromptsReportHeading,
  NO_PROMPT_QUALIFIES,
  NOTHING_CHECKED,
  PROMPT_FILE_REFUSALS,
  REPLACE_HELD_PROMPT,
  REPLACE_OR_RENAME,
} from "./import-prompts-copy";

describe("import prompts copy", () => {
  it("states what the import changes", () => {
    expect(IMPORT_PROMPTS_DESCRIPTION).toBe(
      "Adds the prompts to your clone, under Pending proposal.",
    );
  });

  it("counts the checked prompts in the confirm", () => {
    expect(importPromptsConfirm(0)).toBe("Import prompts");
    expect(importPromptsConfirm(1)).toBe("Import prompt");
    expect(importPromptsConfirm(2)).toBe("Import 2 prompts");
  });

  it("states why the confirm is blocked", () => {
    expect(NO_PROMPT_QUALIFIES).toBe("You can't import any of these prompts.");
    expect(NOTHING_CHECKED).toBe("Check at least one prompt.");
    expect(REPLACE_OR_RENAME).toBe("Change the name, or replace the prompt.");
  });

  it("offers to replace a pasted prompt whose name the Harness contains", () => {
    expect(REPLACE_HELD_PROMPT).toBe("Replace the prompt in the Harness");
    expect(HELD_PROMPT_NAME).toBe(
      "The Harness already contains a prompt with this name.",
    );
  });

  it("gives each refused file one reason and its next step", () => {
    expect(PROMPT_FILE_REFUSALS).toEqual({
      "not-text":
        "Maestro reads only UTF-8 text. Save the file as UTF-8, then select it again.",
      "empty-name":
        "The file name has no letters or digits. Rename the file, then select it again.",
      "invalid-name":
        "The file name can't become a prompt name. Use letters, digits and hyphens, up to 64 characters. Then select the file again.",
      "same-name":
        "Another file has the same name. Rename the file, then select it again.",
      "empty-description":
        "The file has no description in its front matter. Add one, then select the file again.",
      "multiline-description":
        "Keep the description to one line of 1,024 characters or less. Then select the file again.",
      "long-description":
        "Keep the description to one line of 1,024 characters or less. Then select the file again.",
      "empty-text":
        "The file has no prompt text below its front matter. Add the text, then select the file again.",
      "long-text": "The file is over 100 KB. Shorten it, then select it again.",
      "prompt-taken":
        "The Harness already contains a prompt with this name. To replace it, select Import prompts again. Choose the file, then check it under Already in the Harness.",
      "destination-unsafe":
        "The prompt file in the Harness is a link. Replace the link with a real file, then import the prompt again.",
      "destination-unreadable":
        "Make the prompts folder writable, then select Import prompts again.",
      "write-failed":
        "Make the prompts folder writable, then select Import prompts again.",
    });
  });

  it("reports how many prompts landed", () => {
    expect(importPromptsReportHeading(2, 3)).toBe("Imported 2 of 3 prompts");
    expect(importPromptsReportHeading(1, 1)).toBe("Imported 1 of 1 prompt");
  });

  it("says the server did not respond when no table row covers the failure", () => {
    expect(importPromptsNotice(new Error("offline"))).toEqual({
      level: "error",
      label: "Import not confirmed",
      message:
        "The Maestro server didn't respond, so some prompts may already be imported. Select Close, then check the Harness screen.",
    });
  });

  it("names the prompts folder it could not read", () => {
    expect(
      importPromptsNotice(
        new HttpError(422, "", "destination-unreadable", null),
      ),
    ).toEqual({
      level: "error",
      label: "Couldn't read the prompts folder",
      message:
        "Nothing was imported. Make the prompts folder readable, then select Import prompts again.",
    });
  });
});
