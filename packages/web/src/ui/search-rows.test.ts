import { describe, expect, it } from "vitest";
import { searchRows } from "./search-rows";

type Row = { name: string; description: string; category: string | null };

const ROWS: Row[] = [
  {
    name: "workflow-commit",
    description: "Use whenever a commit is about to be made.",
    category: "git",
  },
  {
    name: "review",
    description: "Review the changes since a fixed point.",
    category: "git",
  },
  {
    name: "tdd",
    description: "Test-driven development.",
    category: "engineering",
  },
  { name: "caveman", description: "Terse mode.", category: null },
  {
    name: "research",
    description: "Investigate a question against sources.",
    category: "writing",
  },
];

const found = (query: string): string[] | null =>
  searchRows(ROWS, query)?.map((hit) => hit.row.name) ?? null;

describe("searchRows", () => {
  it("runs no search for an empty or blank search text", () => {
    expect(searchRows(ROWS, "")).toBeNull();
    expect(searchRows(ROWS, "   ")).toBeNull();
  });

  it("finds a row by a word inside its name", () => {
    expect(found("cave")).toEqual(["caveman"]);
    expect(found("flow")).toEqual(["workflow-commit"]);
  });

  it("finds a row by a word from its description or its category name", () => {
    expect(found("question")).toEqual(["research"]);
    expect(found("engineering")).toEqual(["tdd"]);
  });

  it("requires every word, in any order, each in any of the fields", () => {
    expect(found("review git")).toEqual(["review"]);
    expect(found("git review")).toEqual(["review"]);
    expect(found("terse caveman")).toEqual(["caveman"]);
    expect(found("caveman git")).toEqual([]);
  });

  it("treats a hyphen as a word break, in the search text and in the fields", () => {
    expect(found("workflow commit")).toEqual(["workflow-commit"]);
    expect(found("test-driven")).toEqual(["tdd"]);
  });

  it("ignores case and the spaces around the search text", () => {
    expect(found("  CaveMan ")).toEqual(["caveman"]);
  });

  it("forgives a one-letter typo in the name, the description and the category", () => {
    expect(found("comit")).toEqual(["workflow-commit"]);
    expect(found("developmnt")).toEqual(["tdd"]);
    expect(found("enginering")).toEqual(["tdd"]);
  });

  it("does not take an unrelated near word for a match", () => {
    expect(found("commute")).toEqual([]);
    expect(found("gift")).toEqual([]);
  });

  it("marks, per field, the text and the ranges each typed word matched", () => {
    const [hit] = searchRows(ROWS, "workflow commit") ?? [];

    expect(hit?.marked).toEqual({
      name: {
        text: "workflow-commit",
        ranges: [
          [0, 8],
          [9, 15],
        ],
      },
      description: {
        text: "Use whenever a commit is about to be made.",
        ranges: [[15, 21]],
      },
      category: null,
    });
  });

  it("starts a description a few words before a match that sits past its start", () => {
    const [hit] = searchRows(ROWS, "made") ?? [];

    expect(hit?.marked.description).toEqual({
      text: "…about to be made.",
      ranges: [[13, 17]],
    });
  });

  it("keeps a description whole when its match sits near the start", () => {
    const [hit] = searchRows(ROWS, "whenever") ?? [];

    expect(hit?.marked.description).toEqual({
      text: "Use whenever a commit is about to be made.",
      ranges: [[4, 12]],
    });
  });

  it("marks a category match and leaves the fields without one unmarked", () => {
    const [hit] = searchRows(ROWS, "writing") ?? [];

    expect(hit?.marked).toEqual({
      name: null,
      description: null,
      category: { text: "writing", ranges: [[0, 7]] },
    });
  });
});
