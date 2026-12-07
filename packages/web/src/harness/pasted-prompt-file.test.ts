import { describe, expect, it } from "vitest";
import { readPastedPrompt } from "./pasted-prompt-file";

const empty = { value: "", selectionStart: 0, selectionEnd: 0 };

describe("readPastedPrompt", () => {
  it("reads a pasted prompt file's text, description, example, category and front matter", () => {
    expect(
      readPastedPrompt(
        empty,
        "---\ndescription: Review it\nexample: |\n  Review #12.\nmetadata:\n  category: docs\n---\nGo.\n",
      ),
    ).toEqual({
      frontmatter:
        "description: Review it\nexample: |\n  Review #12.\nmetadata:\n  category: docs",
      fields: {
        text: "Go.\n",
        description: "Review it",
        example: "Review #12.\n",
      },
      category: "docs",
    });
  });

  it("leaves out a description and example the file does not give", () => {
    expect(readPastedPrompt(empty, "---\nmodel: opus\n---\nGo.\n")).toEqual({
      frontmatter: "model: opus",
      fields: { text: "Go.\n" },
      category: null,
    });
  });

  it("reads nothing from text without a front matter block", () => {
    expect(readPastedPrompt(empty, "Review $ARGUMENTS.\n")).toBeNull();
  });

  it("reads the paste in place of the selection, with LF line endings", () => {
    expect(
      readPastedPrompt(
        { value: "old text", selectionStart: 0, selectionEnd: 8 },
        "---\r\ndescription: Review\r\n---\r\nRead the diff.\r\n",
      ),
    ).toEqual({
      frontmatter: "description: Review",
      fields: { text: "Read the diff.\n", description: "Review" },
      category: null,
    });
  });

  it("reads nothing when the paste lands after text that keeps the block from opening the file", () => {
    expect(
      readPastedPrompt(
        { value: "Intro ", selectionStart: 6, selectionEnd: 6 },
        "---\ndescription: Review\n---\nGo.\n",
      ),
    ).toBeNull();
  });
});
