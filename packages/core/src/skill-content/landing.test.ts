import { describe, expect, it } from "vitest";
import {
  heldSkillLanding,
  type Landing,
  newSkillLanding,
  unreadableSkillLanding,
} from "./landing";
import { fileContent, skillFiles, skillTree } from "./skill-content";

const CRLF = "One.\r\n";
const LF = "One.\n";

const onDisk = (text: string) =>
  skillFiles([["steps.md", fileContent(Buffer.from(text))]]);
const inGit = (text: string) =>
  skillTree([["steps.md", fileContent(Buffer.from(text)).exact]]);

describe("what a copy's file becomes in the Harness", () => {
  it.each<[string, Landing, string, string]>([
    ["CRLF text in a new skill", newSkillLanding, CRLF, LF],
    ["a file with a NUL byte", newSkillLanding, "\0One.\r\n", "\0One.\r\n"],
    [
      "CRLF text git stores in LF",
      heldSkillLanding(onDisk(LF), inGit(LF)),
      CRLF,
      LF,
    ],
    [
      "CRLF text git stores in LF and checks out in CRLF",
      heldSkillLanding(onDisk(CRLF), inGit(LF)),
      CRLF,
      LF,
    ],
    [
      "CRLF text git stores with CRLF",
      heldSkillLanding(onDisk(CRLF), inGit(CRLF)),
      CRLF,
      CRLF,
    ],
    [
      "LF text git stores with CRLF",
      heldSkillLanding(onDisk(CRLF), inGit(CRLF)),
      LF,
      LF,
    ],
    [
      "CRLF text the skill does not have yet",
      heldSkillLanding(skillFiles([]), skillTree([])),
      CRLF,
      LF,
    ],
    [
      "CRLF text the clone has in CRLF and git does not store",
      heldSkillLanding(onDisk(CRLF), skillTree([])),
      CRLF,
      LF,
    ],
    [
      "CRLF text of a skill git cannot read",
      unreadableSkillLanding,
      CRLF,
      CRLF,
    ],
  ])("settles %s", (_, landing, copy, landed) => {
    expect(landing.bytes("steps.md", Buffer.from(copy)).toString()).toBe(
      landed,
    );
    expect(landing.files(onDisk(copy)).files).toEqual(onDisk(landed).files);
  });
});
