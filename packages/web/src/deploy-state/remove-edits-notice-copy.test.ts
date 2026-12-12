import { describe, expect, it } from "vitest";
import { HttpError } from "../api/http";
import { type CopyExample, expectCopyCatalogue } from "../copy-catalogue";
import {
  keptUnverifiedNotice,
  OTHER_SKILLS_EDITED,
  OTHER_SKILLS_EDITED_STEP,
  PINNED_EDITS_STEP,
  RESTORE_RELEASED_FILES_STEP,
  unwrittenFoldersStep,
} from "./remove-edits-notice-copy";

const LONG = "commit-message-conventions";
const CLAUDE = "~/.claude/skills";
const AGENTS = "~/.agents/skills";

const refused = (body: { notWritten?: string[]; former?: string[] }) =>
  new HttpError(409, "unused", "deployed-diverged-from-lock", body);

const step = (body: { notWritten?: string[]; former?: string[] }) =>
  unwrittenFoldersStep(refused(body)) ?? "";

const CATALOGUE: readonly CopyExample[] = [
  ["Restore the released files", RESTORE_RELEASED_FILES_STEP],
  ["Other skills edited", OTHER_SKILLS_EDITED],
  ["Other skills edited step", OTHER_SKILLS_EDITED_STEP],
  ["Pinned per skill edits step", PINNED_EDITS_STEP],
  [
    "Unverified copy kept · one skill on a repository",
    keptUnverifiedNotice([{ name: LONG, folders: [] }]),
  ],
  [
    "Unverified copy kept · several skills on a repository",
    keptUnverifiedNotice([
      { name: LONG, folders: [] },
      { name: "prototype", folders: [] },
    ]),
  ],
  [
    "Unverified copy kept · one skill in one Global folder",
    keptUnverifiedNotice([{ name: LONG, folders: [CLAUDE] }]),
  ],
  [
    "Unverified copy kept · one skill in both Global folders",
    keptUnverifiedNotice([{ name: LONG, folders: [CLAUDE, AGENTS] }]),
  ],
  [
    "Unverified copy kept · several skills in one shared folder",
    keptUnverifiedNotice([
      { name: LONG, folders: [CLAUDE] },
      { name: "prototype", folders: [CLAUDE] },
    ]),
  ],
  [
    "Unverified copy kept · several skills in different folders",
    keptUnverifiedNotice([
      { name: LONG, folders: [CLAUDE] },
      { name: "prototype", folders: [CLAUDE, AGENTS] },
    ]),
  ],
  [
    "Unwritten folder step · one undetected tool",
    step({ notWritten: [AGENTS] }),
  ],
  [
    "Unwritten folder step · two undetected tools",
    step({ notWritten: [AGENTS, "~/.gemini/skills"] }),
  ],
  ["Unwritten folder step · one former folder", step({ former: [CLAUDE] })],
  [
    "Unwritten folder step · two former folders",
    step({ former: [CLAUDE, "~/.claude-old/skills"] }),
  ],
  [
    "Unwritten folder step · one undetected tool and a former folder",
    step({ notWritten: [AGENTS], former: [CLAUDE] }),
  ],
  [
    "Unwritten folder step · two undetected tools and a former folder",
    step({ notWritten: [AGENTS, "~/.gemini/skills"], former: [CLAUDE] }),
  ],
];

describe("Remove skill local-edits copy", () => {
  it("renders every variant as its catalogue lists it", async () => {
    await expectCopyCatalogue(CATALOGUE);
  });

  it("lists each skill with its folders only when the folders differ", () => {
    expect(
      keptUnverifiedNotice([
        { name: LONG, folders: [CLAUDE] },
        { name: "prototype", folders: [CLAUDE] },
      ]).items,
    ).toBeUndefined();
    expect(
      keptUnverifiedNotice([
        { name: LONG, folders: [CLAUDE] },
        { name: "prototype", folders: [CLAUDE, AGENTS] },
      ]).items,
    ).toHaveLength(2);
  });

  it("states no folder step for a refusal that names no unwritten folder", () => {
    expect(unwrittenFoldersStep(refused({}))).toBeNull();
    expect(
      unwrittenFoldersStep(
        new HttpError(409, "unused", "remove-in-progress", {
          notWritten: [AGENTS],
        }),
      ),
    ).toBeNull();
  });
});
