import { describe, expect, it } from "vitest";
import { type CopyExample, expectCopyCatalogue } from "../copy-catalogue";
import { COPY_EXAMPLE } from "../ui/control-labels";
import {
  COPY_PART_TEXT,
  FINDING_LABEL,
  NAME_NOT_VALID,
  NAME_RULE,
  NO_FILTER_MATCH,
  NO_RELEASED_PROMPTS,
  NO_SEARCH_MATCH,
  NOT_COPIED,
  nameNotValidNotice,
  PATH_FACT,
  PROMPT_PARTS,
  PROMPT_PARTS_LABEL,
  PROMPT_TEXT_HEADING,
  PROMPTS_FACT,
  promptsFactValue,
  SEARCH_LABEL,
  SELECT_ALL_PROMPTS,
  SELECT_PROMPTS,
  selectPromptLabel,
} from "./prompts-copy";

const CATALOGUE: readonly CopyExample[] = [
  ["Search label", SEARCH_LABEL],
  ["Prompts fact", PROMPTS_FACT],
  ["Prompts fact value · every prompt shown", promptsFactValue(3, 3)],
  ["Prompts fact value · some prompts hidden", promptsFactValue(1, 3)],
  ...(
    [
      ["no released prompts", NO_RELEASED_PROMPTS],
      ["no search match", NO_SEARCH_MATCH],
      ["no filter match", NO_FILTER_MATCH],
    ] as const
  ).flatMap(([state, { title, description }]): CopyExample[] => [
    [`Empty table · ${state} · title`, title],
    [`Empty table · ${state} · description`, description],
  ]),
  ["Finding label", FINDING_LABEL],
  ["Name not valid", NAME_NOT_VALID],
  ["Name rule", NAME_RULE],
  ["Name not valid notice", nameNotValidNotice("Review_PR")],
  ["Path fact", PATH_FACT],
  ["Prompt text heading", PROMPT_TEXT_HEADING],
  ...Object.entries(COPY_PART_TEXT).map(
    ([part, label]): CopyExample => [`Copy icon · ${part}`, label],
  ),
  ["Prompt parts switch", PROMPT_PARTS_LABEL],
  ...PROMPT_PARTS.map(
    ({ value, label }): CopyExample => [`Prompt parts · ${value}`, label],
  ),
  ...Object.entries(NOT_COPIED).map(
    ([part, notice]): CopyExample => [`Not copied · ${part}`, notice],
  ),
  ["Select prompts column", SELECT_PROMPTS],
  ["Select all prompts", SELECT_ALL_PROMPTS],
  ["Select one prompt", selectPromptLabel("pr-review")],
];

describe("Prompts copy", () => {
  it("renders every variant as its catalogue lists it", async () => {
    await expectCopyCatalogue(CATALOGUE);
  });

  it("names the example's menu item", () => {
    expect(COPY_EXAMPLE).toBe("Copy example");
  });
});
