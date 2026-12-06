import { describe, expect, it } from "vitest";
import { tourReport } from "../../scripts/smoke-dialogs.mjs";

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
