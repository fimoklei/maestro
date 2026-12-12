import { describe, expect, it } from "vitest";
import { HttpError } from "../api/http";
import { type CopyExample, expectCopyCatalogue } from "../copy-catalogue";
import {
  linkedNotice,
  linkedOf,
  unnamedLink,
  withLinked,
} from "./linked-notice-copy";

const OUTCOME = "Nothing was written.";
const AGAIN = "then deploy again.";

const CATALOGUE: readonly CopyExample[] = [
  [
    "Linked tool folder",
    linkedNotice(
      { kind: "tool-folder", path: "~/.claude/skills" },
      OUTCOME,
      AGAIN,
    ),
  ],
  [
    "Linked skill folder",
    linkedNotice(
      { kind: "skill-folder", path: "~/.claude/skills/tdd" },
      OUTCOME,
      AGAIN,
    ),
  ],
  ["Link not named", unnamedLink(AGAIN)],
];

const NOTICE = { label: "Deploy outcome unknown", message: "unused" };

const symlinked = (linked: unknown) =>
  new HttpError(409, "unused", "destination-symlinked", { linked });

describe("Linked folder copy", () => {
  it("renders every variant as its catalogue lists it", async () => {
    await expectCopyCatalogue(CATALOGUE);
  });

  it("replaces a notice only where the refusal names the link", () => {
    const linked = {
      kind: "skill-folder",
      path: "~/.claude/skills/tdd",
    } as const;
    expect(withLinked(NOTICE, symlinked(linked), OUTCOME, AGAIN)).toEqual(
      linkedNotice(linked, OUTCOME, AGAIN),
    );
    expect(withLinked(NOTICE, symlinked(undefined), OUTCOME, AGAIN)).toBe(
      NOTICE,
    );
  });

  it("reads only a known kind of link with a path", () => {
    expect(linkedOf(symlinked({ kind: "file", path: "x" }))).toBeUndefined();
    expect(linkedOf(symlinked({ kind: "tool-folder" }))).toBeUndefined();
    expect(linkedOf(new TypeError("fetch failed"))).toBeUndefined();
  });
});
