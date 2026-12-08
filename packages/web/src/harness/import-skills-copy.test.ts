import { describe, expect, it } from "vitest";
import { HttpError } from "../api/http";
import {
  folderBlockerNotice,
  IMPORT_SKILLS_DESCRIPTION,
  IMPORT_SKILLS_HINT,
  importSkillsNotice,
  importSkillsScanNotice,
  NO_SKILL_FOLDERS,
  SKILLS_FOLDER_MISSING,
  skillFolderRefusal,
} from "./import-skills-copy";

describe("Import skills copy", () => {
  it("states what the import changes", () => {
    expect(IMPORT_SKILLS_DESCRIPTION).toBe(
      "Copies the skills into your clone, under Pending proposal.",
    );
  });

  it.each([
    [
      "empty-description",
      "SKILL.md has an empty description. Add one, then select the folder again.",
    ],
    ["missing-manifest", "This folder has no SKILL.md, so it isn't a skill."],
    [
      "deployed-copy",
      "Another Harness deployed this copy. Import the skill from that Harness's clone instead.",
    ],
    [
      "name-taken",
      "The Harness already contains a skill with this name. To replace it, select Import skills again. Choose the folder, then check it under Already in the Harness.",
    ],
    [
      "destination-exists",
      "The Harness already contains a folder with the same name. Rename this folder, then select the folder again.",
    ],
    [
      "unsafe-link",
      "The folder contains a symbolic link. Replace the link with a real file, then select Import skills again.",
    ],
    [
      "hard-linked-file",
      "The folder contains a hard-linked file. Replace that file with a plain copy, then select Import skills again.",
    ],
    [
      "special-file",
      "The folder contains a special file. Take it out, then select Import skills again.",
    ],
    [
      "too-many-files",
      "The folder contains over 1,000 files. Remove the files the skill doesn't need, then select Import skills again.",
    ],
    [
      "source-changed",
      "The folder changed during the import. Wait for the change to finish, then select Import skills again.",
    ],
    [
      "not-found",
      "The folder was moved or deleted before Maestro could copy it.",
    ],
    [
      "replaces-own-change",
      "Importing would replace your change under Pending proposal. To replace it, select Import skills again.",
    ],
  ] as const)("states why %s can't be imported", (refusal, sentence) => {
    expect(skillFolderRefusal(refusal)).toBe(sentence);
  });

  it("says nothing landed only when the server refused the request", () => {
    expect(
      importSkillsNotice(new HttpError(400, "x", "bad-request", null)),
    ).toMatchObject({
      label: "Skills not imported",
      message: "Nothing was imported. Select Import skills again.",
    });
    expect(
      importSkillsNotice(new HttpError(500, "x", "internal", null)),
    ).toMatchObject({ label: "Import not confirmed" });
    expect(importSkillsNotice(new TypeError("offline"))).toMatchObject({
      label: "Import not confirmed",
    });
  });

  it("asks for another read when the scan was not answered", () => {
    expect(importSkillsScanNotice(new TypeError("offline"))).toMatchObject({
      label: "Couldn't read the folder",
      message:
        "The Maestro server didn't respond. Select Import skills to read the folder again.",
    });
  });

  it("names the chosen folder it could not read", () => {
    expect(folderBlockerNotice("source-unreadable")).toEqual({
      level: "error",
      label: "Couldn't read the folder",
      message:
        "Nothing was copied. Make the folder readable, then select it again.",
    });
  });

  it("asks for a skill folder, or a folder of skill folders", () => {
    expect(IMPORT_SKILLS_HINT).toBe(
      "Choose a skill folder, or a folder of skill folders.",
    );
    expect(SKILLS_FOLDER_MISSING).toBe(
      "Enter the absolute path of the folder that contains your skills.",
    );
    expect(NO_SKILL_FOLDERS).toEqual({
      label: "No skills in this folder",
      message:
        "A skill folder holds a SKILL.md. Choose a skill folder, or a folder of skill folders.",
    });
  });
});
