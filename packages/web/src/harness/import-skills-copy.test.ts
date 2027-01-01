import type {
  ImportSkillError,
  ImportSkillsError,
  SkillsFolderBlocker,
} from "@maestro/core";
import { describe, expect, it } from "vitest";
import { HttpError } from "../api/http";
import { type CopyExample, expectCopyCatalogue } from "../copy-catalogue";
import { localEditsProblem } from "./import-notice-copy";
import {
  folderBlockerNotice,
  IMPORT_ANOTHER_SKILL,
  IMPORT_SKILLS_DESCRIPTION,
  IMPORT_SKILLS_HINT,
  IMPORT_SKILLS_PLACEHOLDER,
  importSkillsNotice,
  importSkillsScanNotice,
  NO_SKILL_FOLDERS,
  READING_FOLDER,
  SKILLS_FOLDER_MISSING,
  skillFolderProblem,
} from "./import-skills-copy";
import { codes, refusalExamples } from "./server-codes-fixture";

const REFUSALS = codes<ImportSkillError>({
  "source-unreadable": true,
  "outside-root": true,
  "deployed-copy": true,
  "origin-unproven": true,
  "missing-manifest": true,
  "invalid-frontmatter": true,
  "empty-description": true,
  "invalid-name": true,
  "name-taken": true,
  "destination-exists": true,
  "not-found": true,
  "not-a-directory": true,
  "source-changed": true,
  "unsafe-link": true,
  "hard-linked-file": true,
  "special-file": true,
  "too-many-files": true,
  "too-large": true,
  "copy-failed": true,
  "destination-unsafe": true,
  "replaces-own-change": true,
  "nothing-to-carry-back": true,
  "not-configured": true,
});

const BLOCKERS = codes<SkillsFolderBlocker>({
  "source-unreadable": true,
  "outside-root": true,
  "deployed-copy": true,
  "origin-unproven": true,
});

const BATCH_ERRORS = codes<ImportSkillsError>({
  "not-configured": true,
  "import-in-progress": true,
});

const CATALOGUE: readonly CopyExample[] = [
  ["Import skills description", IMPORT_SKILLS_DESCRIPTION],
  ["Folder path hint", IMPORT_SKILLS_HINT],
  ["Folder path placeholder", IMPORT_SKILLS_PLACEHOLDER],
  ["Folder path missing", SKILLS_FOLDER_MISSING],
  ["Reading the folder", READING_FOLDER],
  ["No skills in this folder", NO_SKILL_FOLDERS],
  ...REFUSALS.map(
    (refusal): CopyExample => [
      `Skill folder refused · ${refusal}`,
      skillFolderProblem(refusal),
    ],
  ),
  ...BLOCKERS.map(
    (blocker): CopyExample => [
      `Chosen folder blocked · ${blocker}`,
      folderBlockerNotice(blocker) ?? "",
    ],
  ),
  ...refusalExamples(
    "Folder read refused",
    importSkillsScanNotice,
    BATCH_ERRORS,
  ),
  ["Report · import again", IMPORT_ANOTHER_SKILL],
  ...refusalExamples("Import refused", importSkillsNotice, BATCH_ERRORS).slice(
    0,
    -1,
  ),
  [
    "Import refused · request refused by the server",
    importSkillsNotice(new HttpError(400, "x", "bad-request", null)) ?? "",
  ],
  [
    "Import refused · no answer from the server",
    importSkillsNotice(new TypeError("offline")) ?? "",
  ],
];

describe("Import skills copy", () => {
  it("renders every variant as its catalogue lists it", async () => {
    await expectCopyCatalogue(CATALOGUE);
  });

  it("says nothing landed only when the server refused the request", () => {
    const refused = importSkillsNotice(
      new HttpError(400, "x", "bad-request", null),
    );
    const broke = importSkillsNotice(new HttpError(500, "x", "internal", null));

    expect(broke).toEqual(importSkillsNotice(new TypeError("offline")));
    expect(refused?.label).not.toEqual(broke?.label);
  });

  it("heads each refusal as Import local edits does, a chosen folder's own three and a matching skill excepted", () => {
    const own = REFUSALS.filter(
      (refusal) =>
        skillFolderProblem(refusal).label !== localEditsProblem(refusal).label,
    );

    expect(own).toEqual([
      "source-unreadable",
      "not-found",
      "not-a-directory",
      "nothing-to-carry-back",
    ]);
  });

  it("names no blocker for a folder it can read", () => {
    expect(folderBlockerNotice(null)).toBeNull();
  });
});
