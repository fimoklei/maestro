import { describe, expect, it } from "vitest";
import { checkTableFit, tableFitReport } from "../../scripts/table-fit.mjs";

const fits = {
  screen: "Skills",
  viewport: 1440,
  detailOpen: false,
  tableWidth: 800,
  roomWidth: 800,
  cut: [],
  longestName: 61,
  statusCounts: 2,
};

describe("tableFitReport", () => {
  it("passes a table no wider than the room it scrolls in", () => {
    expect(tableFitReport([fits])).toEqual({ failures: [], skipped: [] });
  });

  it("forgives the sub-pixel rounding of a fitting table", () => {
    expect(tableFitReport([{ ...fits, tableWidth: 800.6 }]).failures).toEqual(
      [],
    );
  });

  it("names the screen, the widths and the overflow of a table that does not fit", () => {
    expect(
      tableFitReport([
        {
          ...fits,
          screen: "Harness",
          viewport: 1104,
          detailOpen: true,
          roomWidth: 438,
          tableWidth: 486,
        },
      ]).failures,
    ).toEqual([
      "Harness, detail pane open, viewport 1104px: the table is 48px wider than its 438px scroll container",
    ]);
  });

  it("names each shown column an open detail pane covers", () => {
    expect(
      tableFitReport([
        {
          ...fits,
          viewport: 900,
          detailOpen: true,
          covered: ["Status", "Actions"],
        },
      ]).failures,
    ).toEqual([
      "Skills, detail pane open, viewport 900px: the detail pane covers the Status, Actions columns",
    ]);
  });

  it("passes a detail pane that covers no shown column", () => {
    expect(
      tableFitReport([{ ...fits, detailOpen: true, covered: [] }]).failures,
    ).toEqual([]);
  });

  it("fails a screen whose detail pane did not open", () => {
    expect(
      tableFitReport([
        fits,
        { screen: "Skills", viewport: 1104, paneOpened: false },
      ]).failures,
    ).toEqual([
      "Skills, viewport 1104px: a row did not open its detail pane, so the table beside it was not measured",
    ]);
  });

  it("names each band 2 value that is cut", () => {
    expect(
      tableFitReport([{ ...fits, viewport: 390, cut: ["v2.0.0", "3"] }])
        .failures,
    ).toEqual(["Skills, viewport 390px: band 2 cuts v2.0.0, 3"]);
  });

  it("passes a band 2 that shows every value whole", () => {
    expect(tableFitReport([{ ...fits, cut: [] }]).failures).toEqual([]);
  });

  it("names the height of each button in a selection bar that has two", () => {
    expect(
      tableFitReport([
        fits,
        {
          screen: "Skills",
          viewport: 390,
          bar: { "Deploy skills": 24, "Set category": 32 },
        },
      ]).failures,
    ).toEqual([
      "Skills, viewport 390px: the selection bar's buttons differ in height: Deploy skills 24px, Set category 32px",
    ]);
  });

  it("passes a selection bar whose buttons share one height", () => {
    expect(
      tableFitReport([
        fits,
        {
          screen: "Skills",
          viewport: 390,
          bar: { "Deploy skills": 32, "Set category": 32 },
        },
      ]).failures,
    ).toEqual([]);
  });

  it("names how far an open detail pane leaves its panel", () => {
    expect(
      tableFitReport([
        { ...fits, viewport: 390, detailOpen: true, paneOverflow: 123.4 },
      ]).failures,
    ).toEqual([
      "Skills, detail pane open, viewport 390px: the detail pane is 123px wider than its panel",
    ]);
  });

  it("passes a detail pane inside its panel, sub-pixel rounding aside", () => {
    expect(
      tableFitReport([
        { ...fits, detailOpen: true, paneOverflow: 0.6, outOfView: [] },
      ]).failures,
    ).toEqual([]);
  });

  it("names each control of an open detail pane that is out of view", () => {
    expect(
      tableFitReport([
        {
          ...fits,
          viewport: 390,
          detailOpen: true,
          outOfView: ["Close diagnose detail", "Actions for diagnose"],
        },
      ]).failures,
    ).toEqual([
      "Skills, detail pane open, viewport 390px: Close diagnose detail, Actions for diagnose out of view",
    ]);
  });

  it("fails a screen with no band 2 row to measure", () => {
    expect(tableFitReport([{ ...fits, cut: null }]).failures).toEqual([
      "Skills, viewport 1440px: no band 2 row to measure",
    ]);
  });

  it("fails a screen whose selection bar did not appear", () => {
    expect(
      tableFitReport([fits, { screen: "Skills", viewport: 390, bar: null }])
        .failures,
    ).toEqual([
      "Skills, viewport 390px: selecting a row showed no selection bar to measure",
    ]);
  });

  it("names each button an open detail pane should have and does not", () => {
    expect(
      tableFitReport([
        { ...fits, detailOpen: true, unfound: ["Close detail button"] },
      ]).failures,
    ).toEqual([
      "Skills, detail pane open, viewport 1440px: no Close detail button to measure",
    ]);
  });

  it("fails Skills seeded without the long name or the two status counts", () => {
    expect(
      tableFitReport([{ ...fits, longestName: 52, statusCounts: 1 }]).failures,
    ).toEqual([
      "Skills, viewport 1440px: the longest name has 52 characters, not the 61 to measure — seed with `pnpm smoke:ready --scenario behind,edits-in-harness`",
      "Skills, viewport 1440px: band 2 shows 1 status counts, not the 2 to measure — seed with `pnpm smoke:ready --scenario behind,edits-in-harness`",
    ]);
  });

  it("fails when Skills showed no rows, since its seed is what gets measured", () => {
    expect(
      tableFitReport([
        { ...fits, screen: "Prompts" },
        { screen: "Skills", viewport: 1440, rows: false },
      ]).failures,
    ).toEqual([
      "Skills, viewport 1440px: no rows to measure — seed with `pnpm smoke:ready --scenario behind,edits-in-harness`",
    ]);
  });

  it("skips a screen that showed no rows to measure", () => {
    expect(
      tableFitReport([
        fits,
        { screen: "Harness", viewport: 1440, rows: false },
      ]),
    ).toEqual({ failures: [], skipped: ["Harness"] });
  });

  it("fails when no screen showed rows to measure", () => {
    expect(
      tableFitReport([{ screen: "Harness", viewport: 1440, rows: false }])
        .failures,
    ).toEqual([
      "no table showed rows to measure — run `pnpm smoke:ready` first",
    ]);
  });
});

describe("checkTableFit", () => {
  it("measures through the given session, also when that is already closed at the end", () => {
    const answer = {
      success: true,
      data: { result: [{ screen: "Skills", viewport: 1440, rows: false }] },
    };

    const fit = checkTableFit({
      webOrigin: "http://localhost:20001",
      browser: {
        session: "maestro-test",
        browse: (command) => {
          if (command === "close") throw new Error("already closed");
          return "";
        },
        browseWithInput: () => JSON.stringify(answer),
      },
    });

    expect(fit.measured).toBe(0);
    expect(fit.failures).toContain(
      "Skills, viewport 1440px: no rows to measure — seed with `pnpm smoke:ready --scenario behind,edits-in-harness`",
    );
  });
});
