import type { EditPromptError } from "@maestro/core";
import { describe, expect, it } from "vitest";
import { HttpError } from "../api/http";
import { type CopyExample, expectCopyCatalogue } from "../copy-catalogue";
import { EDIT_PROMPT } from "../ui/control-labels";
import {
  EDIT_CHANGES,
  type EditScreen,
  EXAMPLE_HINT,
  editPromptNotice,
  editPromptTitle,
  harnessPromptReadNotice,
  longTextNotice,
  NOTHING_CHANGED,
  PROMPT_BOX_LABEL,
  PROMPT_BOX_PARTS,
  PROMPT_FIELD_ERRORS,
  promptReadNotice,
} from "./prompt-copy";
import { refusal, refusalExamples } from "./server-codes-fixture";

const EDIT_CODES: readonly EditPromptError[] = [
  "not-configured",
  "long-text",
  "destination-unsafe",
  "destination-unreadable",
  "import-in-progress",
  "write-failed",
  "prompt-missing",
  "prompt-changed",
];

const READ_CODES: readonly EditPromptError[] = [
  "not-configured",
  "destination-unsafe",
  "destination-unreadable",
  "import-in-progress",
  "prompt-missing",
];

const SCREENS: readonly EditScreen[] = ["harness", "prompts"];

const missing = new HttpError(404, "refused", "prompt-missing");

const CATALOGUE: readonly CopyExample[] = [
  ...Object.entries(PROMPT_FIELD_ERRORS).map(
    ([field, text]): CopyExample => [`Field error · ${field}`, text],
  ),
  ["Prompt box switch", PROMPT_BOX_LABEL],
  ...PROMPT_BOX_PARTS.map(
    ({ value, label }): CopyExample => [`Prompt box part · ${value}`, label],
  ),
  ["Example hint", EXAMPLE_HINT],
  ["Edit prompt label", EDIT_PROMPT],
  ["Edit prompt title", editPromptTitle("pr-review")],
  ["What an edit changes", EDIT_CHANGES],
  ["Edit prompt blocked · nothing changed", NOTHING_CHANGED],
  ["Text over 100 KB", longTextNotice(EDIT_PROMPT)],
  ...SCREENS.flatMap((screen) =>
    refusalExamples(
      `Edit prompt refused on the ${screen} screen`,
      (error) => editPromptNotice(error, { name: "pr-review", screen }),
      EDIT_CODES,
    ),
  ),
  ...refusalExamples(
    "Prompt read refused on the Harness screen",
    harnessPromptReadNotice,
    READ_CODES,
  ),
  ...[true, false].flatMap((localDeletion) =>
    ["github.com/acme/harness", null].map(
      (origin): CopyExample => [
        `Prompt read refused on the Prompts screen · prompt-missing · ${localDeletion ? "deleted in the clone" : "not deleted in the clone"} · ${origin === null ? "origin not read" : "origin read"}`,
        promptReadNotice(missing, {
          name: "pr-review",
          origin,
          localDeletion,
        }) ?? "",
      ],
    ),
  ),
];

describe("Prompt copy", () => {
  it("renders every variant as its catalogue lists it", async () => {
    await expectCopyCatalogue(CATALOGUE);
  });

  it.each([
    ...READ_CODES.filter((code) => code !== "prompt-missing"),
    "unknown",
  ])("states a read refused with %s alike on either screen", (code) => {
    expect(
      promptReadNotice(refusal(code), {
        name: "pr-review",
        origin: null,
        localDeletion: false,
      }),
    ).toEqual(harnessPromptReadNotice(refusal(code)));
  });

  it("leaves out the origin it could not read", () => {
    expect(
      promptReadNotice(missing, {
        name: "pr-review",
        origin: null,
        localDeletion: false,
      }),
    ).not.toHaveProperty("detail");
  });
});
