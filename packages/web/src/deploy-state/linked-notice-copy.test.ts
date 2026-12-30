import { describe, expect, it } from "vitest";
import { HttpError } from "../api/http";
import { type CopyExample, expectCopyCatalogue } from "../copy-catalogue";
import { plainText } from "../ui/phrase";
import {
  linkedNotice,
  linkedOf,
  NOTHING_WRITTEN,
  unnamedLink,
} from "./linked-notice-copy";

const AGAIN = "then deploy again.";

const CATALOGUE: readonly CopyExample[] = [
  [
    "Linked tool folder",
    linkedNotice(
      { kind: "tool-folder", path: "~/.claude/skills" },
      NOTHING_WRITTEN,
      AGAIN,
    ),
  ],
  [
    "Linked skill folder",
    linkedNotice(
      { kind: "skill-folder", path: "~/.claude/skills/tdd" },
      NOTHING_WRITTEN,
      AGAIN,
    ),
  ],
  ["Link not named", unnamedLink(AGAIN)],
];

const symlinked = (linked: unknown) =>
  new HttpError(409, "unused", "destination-symlinked", { linked });

describe("Linked folder copy", () => {
  it.each([
    ["tool-folder", "~/.claude/skills"],
    ["skill-folder", "~/.claude/skills/tdd"],
  ] as const)("keeps the whole run out of the step (%s)", (kind, path) => {
    const notice = linkedNotice({ kind, path }, NOTHING_WRITTEN, AGAIN);
    expect(notice.wholeRun).toBe(NOTHING_WRITTEN);
    expect(plainText(notice.message)).not.toContain(NOTHING_WRITTEN);
  });

  it("renders every variant as its catalogue lists it", async () => {
    await expectCopyCatalogue(CATALOGUE);
  });

  it("reads only a known kind of link with a path", () => {
    expect(linkedOf(symlinked({ kind: "file", path: "x" }))).toBeUndefined();
    expect(linkedOf(symlinked({ kind: "tool-folder" }))).toBeUndefined();
    expect(linkedOf(new TypeError("fetch failed"))).toBeUndefined();
  });
});
