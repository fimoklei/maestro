import type { CopyFacts } from "@maestro/core";
import { describe, expect, it } from "vitest";
import { type CopyExample, expectCopyCatalogue } from "../copy-catalogue";
import {
  ADD_A_CATEGORY,
  CATEGORIES_NOT_READ,
  CATEGORIES_READ_FAILED,
  CATEGORIES_SENTENCE,
  CATEGORY_FACT,
  CATEGORY_FIELD,
  CATEGORY_NAME_ERRORS,
  CATEGORY_NAME_LABEL,
  CATEGORY_NOT_ADDED,
  CATEGORY_NOT_CONFIGURED,
  CATEGORY_NOT_SET,
  CATEGORY_NOT_SET_AFTER_EDIT,
  CHANGE_THE_NAME,
  COPY_CATEGORIES,
  COPY_FAILED_HEADING,
  COPY_FROM_HARNESS,
  COPY_HARNESS_CATEGORIES,
  COPY_MODE_COPY,
  COPY_ROW_SENTENCE,
  categoriesUnreadable,
  categoryNotSet,
  categoryNotSetAfterImport,
  copyFailed,
  copyGroupLegend,
  copyIntro,
  copyPreviewFailed,
  copySkipped,
  countInCategory,
  countWords,
  DELETE_CATEGORY,
  deleteCategoryTitle,
  deleteMoves,
  emptyCategoryDeleted,
  HARNESS_CATEGORIES,
  HARNESS_CATEGORIES_CHANGED,
  harnessCategoriesChanged,
  harnessCategoriesCount,
  harnessCategoriesFaulty,
  LOADING_CATEGORIES,
  MANAGE_CATEGORIES,
  MOVE_TO,
  NO_CATEGORIES,
  NO_CATEGORIES_OR_COPY,
  NO_CATEGORIES_SENTENCE,
  NO_ITEMS,
  nameExistsError,
  newIn,
  notDeleted,
  notRenamed,
  RELEASE_UNREAD,
  RENAME_CATEGORY,
  REREAD_CATEGORIES,
  renameCategoryTitle,
  renameHint,
  replaceWarning,
  setCategoryFor,
  spelledInYourList,
} from "./categories-copy";

const taken = (facts: Partial<CopyFacts>): CopyFacts => ({
  added: [],
  deleted: [],
  unchanged: [],
  respelled: [],
  moved: { skills: 0, prompts: 0 },
  uncategorised: { skills: 0, prompts: 0 },
  ...facts,
});

const REPLACE_TAKES: readonly [string, Partial<CopyFacts>][] = [
  [
    "the worked example",
    {
      deleted: ["Drafts"],
      moved: { skills: 2, prompts: 0 },
      uncategorised: { skills: 0, prompts: 1 },
    },
  ],
  ["two empty deleted categories", { deleted: ["Drafts", "Research"] }],
  ["one empty deleted category", { deleted: ["Drafts"] }],
  [
    "three deleted categories",
    {
      deleted: ["Drafts", "Ideas", "Research"],
      uncategorised: { skills: 0, prompts: 1 },
    },
  ],
  [
    "five deleted categories",
    {
      deleted: ["Drafts", "Ideas", "Notes", "Research", "Tools"],
      uncategorised: { skills: 3, prompts: 2 },
    },
  ],
  [
    "moves and clears without a deleted category",
    {
      moved: { skills: 1, prompts: 0 },
      uncategorised: { skills: 0, prompts: 2 },
    },
  ],
  ["one move alone", { moved: { skills: 1, prompts: 0 } }],
  [
    "a skill moved and a skill cleared",
    {
      moved: { skills: 1, prompts: 0 },
      uncategorised: { skills: 1, prompts: 0 },
    },
  ],
];

const CODES = ["no-harness-categories", "harness-categories-unread", null];

const SET_CATEGORY_REFUSALS = [
  ["category-not-found", { type: "skill", count: 1, reread: "Re-read Skills" }],
  ["item-not-found", { type: "skill", count: 1, reread: "Re-read Skills" }],
  ["item-not-found", { type: "skill", count: 3, reread: "Re-read Skills" }],
  ["item-not-found", { type: "prompt", count: 1, reread: "Re-read Prompts" }],
  ["item-not-found", { type: "prompt", count: 1, reread: "Re-read Harness" }],
  ["item-not-found", { type: "prompt", count: 2, reread: "Re-read Prompts" }],
  ["other", { type: "skill", count: 1, reread: "Re-read Skills" }],
] as const;

const CARRIED = [
  [3, 2],
  [1, 1],
  [2, 0],
  [1, 0],
  [0, 3],
  [0, 1],
  [0, 4],
] as const;

const CATALOGUE: readonly CopyExample[] = [
  ["Categories list heading", MANAGE_CATEGORIES],
  ["Categories sentence", CATEGORIES_SENTENCE],
  ["No categories", NO_CATEGORIES],
  ["No categories sentence", NO_CATEGORIES_SENTENCE],
  ["No categories · Harness categories to copy", NO_CATEGORIES_OR_COPY],
  ["Harness categories section", HARNESS_CATEGORIES],
  ["Harness categories count · several", harnessCategoriesCount(6)],
  ["Harness categories count · one", harnessCategoriesCount(1)],
  ["Harness categories faulty", harnessCategoriesFaulty("v1.5.0")],
  ["Harness categories changed · dot", HARNESS_CATEGORIES_CHANGED],
  ["Harness categories changed", harnessCategoriesChanged("v1.5.0")],
  ["New in release", newIn("v1.5.0")],
  ["Copy Harness categories", COPY_HARNESS_CATEGORIES],
  ["Copy from Harness", COPY_FROM_HARNESS],
  ["Copy row sentence", COPY_ROW_SENTENCE],
  ["Copy categories", COPY_CATEGORIES],
  ["Copy intro · several", copyIntro("v1.5.0", 6)],
  ["Copy intro · one", copyIntro("v1.5.0", 1)],
  ["Copy skipped · one", copySkipped(1)],
  ["Copy skipped · several", copySkipped(2)],
  ...Object.entries(COPY_MODE_COPY).flatMap(
    ([mode, { label, description }]): CopyExample[] => [
      [`Copy mode · ${mode} · label`, label],
      [`Copy mode · ${mode} · description`, description],
    ],
  ),
  ["Copy group · added", copyGroupLegend("added", 2)],
  ["Copy group · deleted", copyGroupLegend("deleted", 1)],
  ["Copy group · unchanged", copyGroupLegend("unchanged", 0)],
  ["Spelled in your list", spelledInYourList("code review")],
  ...REPLACE_TAKES.map(
    ([variant, facts]): CopyExample => [
      `Replace warning · ${variant}`,
      replaceWarning(taken(facts)) ?? "",
    ],
  ),
  ["Loading categories", LOADING_CATEGORIES],
  ["Release unread", RELEASE_UNREAD],
  ...CODES.map(
    (code): CopyExample => [
      `Copy preview failed · ${code ?? "other cause"}`,
      copyPreviewFailed(code),
    ],
  ),
  ["Copy failed heading", COPY_FAILED_HEADING],
  ...CODES.map(
    (code): CopyExample => [
      `Copy failed · ${code ?? "other cause"}`,
      copyFailed(code),
    ],
  ),
  ["Add a category", ADD_A_CATEGORY],
  ["Category name label", CATEGORY_NAME_LABEL],
  ["Re-read Categories", REREAD_CATEGORIES],
  ["No items", NO_ITEMS],
  ["Count · one skill", countWords(1, "skill")],
  ["Count · several skills", countWords(3, "skill")],
  ["Count · one prompt", countWords(1, "prompt")],
  ["Count · several prompts", countWords(2, "prompt")],
  ["Count link · skills", countInCategory(3, "skill", "Planning")],
  ["Count link · prompt", countInCategory(1, "prompt", "Planning")],
  ...Object.entries(CATEGORY_NAME_ERRORS).map(
    ([problem, text]): CopyExample => [`Name refusal · ${problem}`, text],
  ),
  ["Name exists", nameExistsError("Code review")],
  ["Categories not read", CATEGORIES_NOT_READ],
  [
    "Categories unreadable",
    categoriesUnreadable("/Users/me/.maestro/config.json"),
  ],
  ["Categories read failed", CATEGORIES_READ_FAILED],
  ["Category not added", CATEGORY_NOT_ADDED],
  ["Category not configured", CATEGORY_NOT_CONFIGURED],
  ["Category fact", CATEGORY_FACT],
  ["Set category for · one item", setCategoryFor("tdd")],
  ["Set category for · several items", setCategoryFor("3 skills")],
  ["Category field", CATEGORY_FIELD.label],
  ["Category not set", CATEGORY_NOT_SET],
  ["Category not set after edit", CATEGORY_NOT_SET_AFTER_EDIT],
  ...SET_CATEGORY_REFUSALS.map(
    ([code, items]): CopyExample => [
      `Set category refused · ${code} · ${items.count} ${items.type} · ${items.reread}`,
      categoryNotSet(code, items),
    ],
  ),
  [
    "Category not set after import · one skill",
    categoryNotSetAfterImport("skill", 1),
  ],
  [
    "Category not set after import · several skills",
    categoryNotSetAfterImport("skill", 2),
  ],
  [
    "Category not set after import · one prompt",
    categoryNotSetAfterImport("prompt", 1),
  ],
  [
    "Category not set after import · several prompts",
    categoryNotSetAfterImport("prompt", 2),
  ],
  ["Rename category", RENAME_CATEGORY],
  ["Delete category", DELETE_CATEGORY],
  ["Rename category title", renameCategoryTitle("Planning")],
  ["Delete category title", deleteCategoryTitle("Planning")],
  ["Change the name", CHANGE_THE_NAME],
  ["Move to", MOVE_TO],
  ...CARRIED.map(
    ([skills, prompts]): CopyExample => [
      `Rename hint · ${skills} skills · ${prompts} prompts`,
      renameHint(skills, prompts) ?? "",
    ],
  ),
  ...CARRIED.map(
    ([skills, prompts]): CopyExample => [
      `Delete moves · ${skills} skills · ${prompts} prompts`,
      deleteMoves(skills, prompts),
    ],
  ),
  ["Empty category deleted", emptyCategoryDeleted("Release notes")],
  ...(["category-not-found", "other"] as const).flatMap(
    (code): CopyExample[] => [
      [`Not renamed · ${code}`, notRenamed(code)],
      [`Not deleted · ${code}`, notDeleted(code)],
    ],
  ),
];

describe("Categories copy", () => {
  it("renders every variant as its catalogue lists it", async () => {
    await expectCopyCatalogue(CATALOGUE);
  });

  it("states a faulty Harness file as a warning and a change as info", () => {
    expect(harnessCategoriesFaulty("v1.5.0").level).toBe("warning");
    expect(harnessCategoriesChanged("v1.5.0").level).toBe("info");
  });

  it("warns what Replace takes as a warning", () => {
    for (const [, facts] of REPLACE_TAKES) {
      expect(replaceWarning(taken(facts))?.level).toBe("warning");
    }
  });

  it.each<[string, Partial<CopyFacts>]>([
    ["only adds", { added: ["Planning"] }],
    ["the lists are equal", { unchanged: ["Review"] }],
    [
      "only respells",
      {
        unchanged: ["Code Review"],
        respelled: [{ name: "Code Review", was: "code review" }],
      },
    ],
  ])("warns of nothing when Replace %s", (_, facts) => {
    expect(replaceWarning(taken(facts))).toBeNull();
  });

  it("states every failed copy, set, rename and delete as an error", () => {
    for (const code of CODES) {
      expect(copyPreviewFailed(code).level).toBe("error");
      expect(copyFailed(code).level).toBe("error");
    }
    for (const [code, items] of SET_CATEGORY_REFUSALS) {
      expect(categoryNotSet(code, items).level).toBe("error");
    }
    expect(CATEGORY_NOT_SET_AFTER_EDIT.level).toBe("error");
    for (const code of ["category-not-found", "other"] as const) {
      expect(notRenamed(code).level).toBe("error");
      expect(notDeleted(code).level).toBe("error");
    }
  });

  it("labels the Category field without a hint", () => {
    expect(Object.keys(CATEGORY_FIELD)).toEqual(["label"]);
  });

  it("gives an empty category no rename hint", () => {
    expect(renameHint(0, 0)).toBeUndefined();
  });
});
