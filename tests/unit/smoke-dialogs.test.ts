import { describe, expect, it } from "vitest";
import {
  DIALOG_TOUR,
  tourReport,
  tourStops,
} from "../../scripts/smoke-dialogs.mjs";

describe("tourStops", () => {
  it("keeps every dialog when no filter is given", () => {
    expect(tourStops(null)).toEqual(DIALOG_TOUR);
  });

  it("keeps the dialogs whose name contains the filter, in any case", () => {
    expect(tourStops("update TARGET").map(({ dialog }) => dialog)).toEqual([
      "Deploy-state · Update target",
      "Deploy-state · Update target on Global",
    ]);
  });

  it("keeps none when no dialog matches", () => {
    expect(tourStops("no such dialog")).toEqual([]);
  });
});

describe("tourReport", () => {
  it("prints one line per dialog and passes when each one opened", () => {
    expect(
      tourReport([
        { dialog: "Repositories · Register", title: "Register repository" },
        { dialog: "Settings · Add category", title: "Add category" },
      ]),
    ).toEqual({
      lines: [
        'Repositories · Register: opened ("Register repository")',
        'Settings · Add category: opened ("Add category")',
      ],
      exitCode: 0,
    });
  });

  it("names why a dialog was not reached and fails the run", () => {
    expect(
      tourReport([
        { dialog: "Repositories · Register", title: "Register repository" },
        {
          dialog: "Harness · Publish release",
          reason: 'no button "Create a release"',
        },
      ]),
    ).toEqual({
      lines: [
        'Repositories · Register: opened ("Register repository")',
        'Harness · Publish release: not reached (no button "Create a release")',
      ],
      exitCode: 1,
    });
  });
});
