import { describe, expect, it } from "vitest";
import { plainText } from "../ui/phrase";
import {
  keptUnverifiedNotice,
  OTHER_SKILLS_EDITED,
  OTHER_SKILLS_EDITED_STEP,
  PINNED_EDITS_STEP,
  RESTORE_RELEASED_FILES_STEP,
} from "./remove-edits-notice-copy";

describe("the one next step of each local-edits reading", () => {
  it("restores the released files of a skill's own edited copy", () => {
    expect(RESTORE_RELEASED_FILES_STEP).toBe(
      "First select Deploy skill to restore the released files.",
    );
  });

  it("names other skills' edits by the row word approved on #2095", () => {
    expect(OTHER_SKILLS_EDITED).toBe("Other skills have local edits");
  });

  it("starts the import route when other skills have local edits", () => {
    expect(OTHER_SKILLS_EDITED_STEP).toBe(
      "Removing would overwrite their edits. On Deploy-state, select Import local edits first.",
    );
  });

  it("sends a Pinned per skill target to the reader's clone", () => {
    expect(PINNED_EDITS_STEP).toBe(
      "Save your changes, then restore the deployed files in your clone.",
    );
  });
});

const LONG = "commit-message-conventions";
const CLAUDE = "~/.claude/skills";
const AGENTS = "~/.agents/skills";

const read = (kept: { name: string; folders: string[] }[]) => {
  const notice = keptUnverifiedNotice(kept);
  return {
    label: notice.label,
    message: plainText(notice.message),
    detail: plainText(notice.detail ?? ""),
    items: notice.items?.map(plainText),
  };
};

const ONE_DETAIL =
  "Maestro holds no record of this copy's deployed files. To keep any edits, copy its folder elsewhere before you remove the skill.";
const MANY_DETAIL =
  "Maestro holds no record of these copies' deployed files. To keep any edits, copy their folders elsewhere before you remove the skill.";

describe("the warning over an Unverified copy of a skill that stays", () => {
  it("names one skill on a repository", () => {
    expect(read([{ name: LONG, folders: [] }])).toEqual({
      label: "Overwrites an unverified skill",
      message: `Removing a skill also redeploys existing skills. ${LONG} is unverified, so any edits in its copy will be lost.`,
      detail: ONE_DETAIL,
      items: undefined,
    });
  });

  it("names several skills on a repository", () => {
    expect(
      read([
        { name: LONG, folders: [] },
        { name: "prototype", folders: [] },
      ]),
    ).toEqual({
      label: "Overwrites 2 unverified skills",
      message: `Removing a skill also redeploys existing skills. ${LONG} and prototype are unverified, so any edits in their copies will be lost.`,
      detail: MANY_DETAIL,
      items: undefined,
    });
  });

  it("names the one Global folder of one skill", () => {
    expect(read([{ name: LONG, folders: [CLAUDE] }])).toEqual({
      label: "Overwrites an unverified skill",
      message: `Removing a skill also redeploys existing skills. ${LONG} is unverified in ${CLAUDE}, so any edits in that copy will be lost.`,
      detail: ONE_DETAIL,
      items: undefined,
    });
  });

  it("names both Global folders of one skill", () => {
    expect(read([{ name: LONG, folders: [CLAUDE, AGENTS] }])).toEqual({
      label: "Overwrites an unverified skill",
      message: `Removing a skill also redeploys existing skills. ${LONG} is unverified in ${CLAUDE} and ${AGENTS}, so any edits in those copies will be lost.`,
      detail: MANY_DETAIL,
      items: undefined,
    });
  });

  it("names the folder several skills share", () => {
    expect(
      read([
        { name: LONG, folders: [CLAUDE] },
        { name: "prototype", folders: [CLAUDE] },
      ]),
    ).toEqual({
      label: "Overwrites 2 unverified skills",
      message: `Removing a skill also redeploys existing skills. ${LONG} and prototype are unverified in ${CLAUDE}, so any edits in their copies will be lost.`,
      detail: MANY_DETAIL,
      items: undefined,
    });
  });

  it("lists each skill with its own folders when they differ", () => {
    expect(
      read([
        { name: LONG, folders: [CLAUDE] },
        { name: "prototype", folders: [CLAUDE, AGENTS] },
      ]),
    ).toEqual({
      label: "Overwrites 2 unverified skills",
      message:
        "Removing a skill also redeploys existing skills. These skills are unverified, so any edits in their copies will be lost:",
      detail: MANY_DETAIL,
      items: [`${LONG} in ${CLAUDE}`, `prototype in ${CLAUDE} and ${AGENTS}`],
    });
  });
});
