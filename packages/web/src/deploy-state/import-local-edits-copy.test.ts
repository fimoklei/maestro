import { describe, expect, it } from "vitest";
import { HttpError } from "../api/http";
import { machineValues } from "../test-utils";
import { plainText } from "../ui/phrase";
import {
  alreadyInHarnessLegend,
  COPIES_DIFFER_LINE,
  COPY_TO_IMPORT,
  cannotBeImportedLegend,
  copiesDifferLegend,
  IMPORT_LOCAL_EDITS_DESCRIPTION,
  importConfirmLabel,
  importReportDescription,
  importReportHeading,
  localEditsCheckNotice,
  localEditsImportNotice,
  MERGE_COPIES_LINE,
  NO_LOCAL_EDITS,
  NO_SKILL_QUALIFIES,
  NOTHING_CHECKED,
  noLocalEditsLine,
  OWN_CHANGE_LINE,
  ownChangeLegend,
  ownChangeUndoesLine,
  REPLACES_LINE,
  SELECT_A_COPY,
  UNSELECTED_COPIES_LINE,
  undoesNewerLegend,
  undoesNewerLine,
} from "./import-local-edits-copy";

describe("Import local edits copy", () => {
  it("names the group of rows that replace what the Harness holds", () => {
    expect(alreadyInHarnessLegend(1)).toBe("⚠ Already in the Harness · 1");
    expect(REPLACES_LINE).toBe("Replaces the one in the Harness");
    expect(ownChangeLegend(1)).toBe("⚠ Replaces a change not yet proposed · 1");
    expect(OWN_CHANGE_LINE).toBe("Replaces your change under Pending proposal");
    expect(plainText(ownChangeUndoesLine("v1.4.0"))).toBe(
      "Replaces your change under Pending proposal. Also undoes newer Harness changes since release v1.4.0.",
    );
    expect(machineValues(ownChangeUndoesLine("v1.4.0"))).toEqual(["v1.4.0"]);
  });

  it("states the differing copies block and its radio group", () => {
    expect(copiesDifferLegend(1)).toBe("⚠ Copies differ · 1");
    expect(copiesDifferLegend(2)).toBe("⚠ Copies differ · 2");
    expect(COPIES_DIFFER_LINE).toBe("Select a copy to import.");
    expect(COPY_TO_IMPORT).toBe("Copy to import");
    expect(MERGE_COPIES_LINE).toBe(
      "To keep all edits, merge them into one folder yourself. Then cancel, select Re-read Deploy-state and select Import local edits again.",
    );
    expect(UNSELECTED_COPIES_LINE).toBe(
      "Copies you don't select stay as they are. Update target replaces them only if you check Discard local edits.",
    );
    expect(SELECT_A_COPY).toBe("Select a copy.");
  });

  it("counts the checked skills in the confirm", () => {
    expect(importConfirmLabel(0, 0)).toBe("Import skills");
    expect(importConfirmLabel(1, 0)).toBe("Import skill");
    expect(importConfirmLabel(3, 0)).toBe("Import 3 skills");
  });

  it("counts the checked skills that undo newer Harness changes", () => {
    expect(importConfirmLabel(1, 1)).toBe(
      "Import skill · 1 undoes newer changes",
    );
    expect(importConfirmLabel(3, 2)).toBe(
      "Import 3 skills · 2 undo newer changes",
    );
  });

  it("names the group that undoes newer Harness changes and its release", () => {
    expect(undoesNewerLegend(2)).toBe("⚠ Undoes newer Harness changes · 2");
    expect(plainText(undoesNewerLine("v1.4.0"))).toBe(
      "Deployed from release v1.4.0.",
    );
    expect(machineValues(undoesNewerLine("v1.4.0"))).toEqual(["v1.4.0"]);
  });

  it("states what the import changes", () => {
    expect(IMPORT_LOCAL_EDITS_DESCRIPTION).toBe(
      "Copies the edits into your clone, under Pending proposal.",
    );
  });

  it("describes a Report by its summary, then the next step once any item landed", () => {
    expect(importReportDescription("Imported 0 of 1 skill", 0)).toBe(
      "Imported 0 of 1 skill.",
    );
    expect(importReportDescription("Imported 1 of 2 skills", 1)).toBe(
      "Imported 1 of 2 skills. On the Harness screen, check it under Pending proposal, then select Propose changes.",
    );
    expect(importReportDescription("Imported 3 of 3 skills", 3)).toBe(
      "Imported 3 of 3 skills. On the Harness screen, check them under Pending proposal, then select Propose changes.",
    );
  });

  it("heads a partial run with what landed of what was asked", () => {
    expect(importReportHeading(1, 2)).toBe("Imported 1 of 2 skills");
    expect(importReportHeading(0, 1)).toBe("Imported 0 of 1 skill");
  });

  it("names the refused group and an empty target", () => {
    expect(cannotBeImportedLegend(2)).toBe("✕ Can't be imported · 2");
    expect(NO_SKILL_QUALIFIES).toBe("You can't import any of these skills.");
    expect(NOTHING_CHECKED).toBe("Check at least one skill.");
    expect(NO_LOCAL_EDITS).toBe("No local edits");
    expect(plainText(noLocalEditsLine("…/me/project"))).toBe(
      "No skill on …/me/project changed after deployment.",
    );
  });

  it("states a failed check as nothing imported", () => {
    expect(localEditsCheckNotice(new HttpError(500, "x"))).toMatchObject({
      label: "Local edits not checked",
      message:
        "Nothing was imported. Select Close, then select Import local edits again.",
    });
  });

  it.each([
    [
      "not-configured",
      "No Harness connected",
      "Select Change Harness location in Settings, then select Import local edits again.",
    ],
    [
      "repo-not-registered",
      "Repository not registered",
      "Select Register repository on the Repositories screen, then select Import local edits again.",
    ],
    [
      "unfinished-operation",
      "Unfinished operation",
      "An earlier change on this target didn't finish. Finish it on the Deploy-state screen, then select Import local edits again.",
    ],
    [
      "target-unreadable",
      "Couldn't read the deployment record",
      "Nothing was imported. Repair or delete apm.lock.yaml in the target, then select Import local edits again.",
    ],
    [
      "import-in-progress",
      "Harness busy",
      "Wait for that change to finish, then select Import local edits again.",
    ],
  ] as const)(
    "names the %s block on check and on import",
    (code, label, message) => {
      const error = new HttpError(409, "x", code);
      expect(localEditsCheckNotice(error)).toMatchObject({ label, message });
      expect(localEditsImportNotice(error)).toMatchObject({ label, message });
    },
  );

  it("tells a refused run from an unanswered one", () => {
    expect(localEditsImportNotice(new HttpError(500, "x"))).toMatchObject({
      label: "Local edits not checked",
    });
    expect(localEditsImportNotice(new TypeError("fetch failed"))).toMatchObject(
      {
        label: "Import not confirmed",
        message:
          "The Maestro server didn't respond, so some skills may have landed. Select Close, then check the Harness screen.",
      },
    );
  });
});
