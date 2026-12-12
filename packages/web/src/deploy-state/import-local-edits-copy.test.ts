import type { LocalEditsError } from "@maestro/core";
import { describe, expect, it } from "vitest";
import { HttpError } from "../api/http";
import { type CopyExample, expectCopyCatalogue } from "../copy-catalogue";
import { machineValues } from "../test-utils";
import {
  ALREADY_IN_HARNESS,
  alreadyInHarnessLegend,
  COPIES_DIFFER_LINE,
  COPY_TO_IMPORT,
  canBeImportedLegend,
  cannotBeImportedLegend,
  copiesDifferLegend,
  IMPORT_LOCAL_EDITS_DESCRIPTION,
  IMPORTED,
  importConfirmLabel,
  importLocalEditsTitle,
  importReportDescription,
  importReportHeading,
  localEditsCheckNotice,
  localEditsImportNotice,
  MERGE_COPIES_LINE,
  NO_LOCAL_EDITS,
  NO_SKILL_QUALIFIES,
  NOT_IMPORTED,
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

const LEGENDS = [
  ["can be imported", canBeImportedLegend],
  ["can't be imported", cannotBeImportedLegend],
  ["already in the Harness", alreadyInHarnessLegend],
  ["replaces a change not yet proposed", ownChangeLegend],
  ["copies differ", copiesDifferLegend],
  ["undoes newer Harness changes", undoesNewerLegend],
] as const;

const BLOCKS: readonly LocalEditsError[] = [
  "not-configured",
  "repo-not-registered",
  "unfinished-operation",
  "target-unreadable",
  "import-in-progress",
];

const notice = (read: ReturnType<typeof localEditsCheckNotice>) => {
  if (read === null) throw new Error("No notice");
  return read;
};

const CATALOGUE: readonly CopyExample[] = [
  ["Title", importLocalEditsTitle("…/me/project")],
  ["Description", IMPORT_LOCAL_EDITS_DESCRIPTION],
  ...LEGENDS.flatMap(([label, legend]): CopyExample[] => [
    [`Legend · ${label} · one`, legend(1)],
    [`Legend · ${label} · several`, legend(2)],
  ]),
  ["Already in the Harness", ALREADY_IN_HARNESS],
  ["Replaces line", REPLACES_LINE],
  ["Own change line", OWN_CHANGE_LINE],
  ["Own change line · undoes newer changes", ownChangeUndoesLine("v1.4.0")],
  ["Copies differ line", COPIES_DIFFER_LINE],
  ["Copy to import", COPY_TO_IMPORT],
  ["Merge copies line", MERGE_COPIES_LINE],
  ["Unselected copies line", UNSELECTED_COPIES_LINE],
  ["Select a copy", SELECT_A_COPY],
  ["No skill qualifies", NO_SKILL_QUALIFIES],
  ["Nothing checked", NOTHING_CHECKED],
  ["No local edits", NO_LOCAL_EDITS],
  ["No local edits line", noLocalEditsLine("…/me/project")],
  ["Undoes newer changes line", undoesNewerLine("v1.4.0")],
  ["Confirm · nothing checked", importConfirmLabel(0, 0)],
  ["Confirm · one skill", importConfirmLabel(1, 0)],
  ["Confirm · several skills", importConfirmLabel(3, 0)],
  ["Confirm · one skill undoes newer changes", importConfirmLabel(1, 1)],
  ["Confirm · several skills undo newer changes", importConfirmLabel(3, 2)],
  ["Report heading · one asked", importReportHeading(0, 1)],
  ["Report heading · several asked", importReportHeading(1, 2)],
  [
    "Report description · none landed",
    importReportDescription(importReportHeading(0, 1), 0),
  ],
  [
    "Report description · one landed",
    importReportDescription(importReportHeading(1, 2), 1),
  ],
  [
    "Report description · several landed",
    importReportDescription(importReportHeading(3, 3), 3),
  ],
  ["Not imported", NOT_IMPORTED],
  ["Imported", IMPORTED],
  [
    "Check notice · failed",
    notice(localEditsCheckNotice(new HttpError(500, "x"))),
  ],
  ...BLOCKS.map(
    (code): CopyExample => [
      `Check and import notice · ${code}`,
      notice(localEditsCheckNotice(new HttpError(409, "x", code))),
    ],
  ),
  [
    "Import notice · server didn't respond",
    notice(localEditsImportNotice(new TypeError("fetch failed"))),
  ],
];

describe("Import local edits copy", () => {
  it("renders every variant as its catalogue lists it", async () => {
    await expectCopyCatalogue(CATALOGUE);
  });

  it("sets apart the release in the lines that name one", () => {
    expect(machineValues(ownChangeUndoesLine("v1.4.0"))).toEqual(["v1.4.0"]);
    expect(machineValues(undoesNewerLine("v1.4.0"))).toEqual(["v1.4.0"]);
  });

  it.each(BLOCKS)("names the %s block alike on check and on import", (code) => {
    const error = new HttpError(409, "x", code);
    expect(localEditsImportNotice(error)).toEqual(localEditsCheckNotice(error));
  });

  it("tells a refused run from an unanswered one", () => {
    expect(localEditsImportNotice(new HttpError(500, "x"))).toEqual(
      localEditsCheckNotice(new HttpError(500, "x")),
    );
    expect(localEditsImportNotice(new TypeError("fetch failed"))).not.toEqual(
      localEditsCheckNotice(new TypeError("fetch failed")),
    );
  });
});
