import { describe, expect, it } from "vitest";
import { fixturesToCommit, marksToWrite } from "../../scripts/apm-refresh.mjs";

const known = ["apm-install-ok.txt", "apm-view-versions.txt"];
const ceilingMerge = {
  role: "ceiling",
  verdict: "merge",
  summary: [],
  refreshed: ["apm-install-ok.txt"],
};

describe("fixturesToCommit", () => {
  it("commits the fixtures the ceiling leg refreshed on its merge verdict", () => {
    expect(fixturesToCommit(ceilingMerge, known)).toEqual([
      "apm-install-ok.txt",
    ]);
  });

  it.each([
    ["a decision-needed verdict", { verdict: "decision-needed" }],
    ["an inconclusive verdict", { verdict: "inconclusive" }],
    ["the floor leg", { role: "floor" }],
  ])("commits nothing for %s", (_, change) => {
    expect(fixturesToCommit({ ...ceilingMerge, ...change }, known)).toEqual([]);
  });

  it("refuses a refreshed name that is no captured fixture", () => {
    const result = { ...ceilingMerge, refreshed: ["../../.github/x.yml"] };

    expect(() => fixturesToCommit(result, known)).toThrow(
      "not a captured fixture: ../../.github/x.yml",
    );
  });

  it("refuses a result with no list of refreshed fixtures", () => {
    expect(() =>
      fixturesToCommit({ role: "ceiling", verdict: "merge" }, known),
    ).toThrow("gate result names no refreshed fixtures");
  });

  it("refuses a refreshed name that is not a string", () => {
    expect(() =>
      fixturesToCommit({ ...ceilingMerge, refreshed: [7] }, known),
    ).toThrow("gate result names no refreshed fixtures");
  });
});

describe("marksToWrite", () => {
  const result = {
    ...ceilingMerge,
    captures: {
      "apm-install-ok.txt": "differs",
      "apm-view-versions.txt": "same",
    },
  };

  it("marks every capture of the ceiling leg's merge verdict, as --write marks them", () => {
    expect(marksToWrite(result, known)).toEqual(
      new Map([
        ["apm-install-ok.txt", "differs"],
        ["apm-view-versions.txt", "same"],
      ]),
    );
  });

  it("marks nothing for the floor leg", () => {
    expect(marksToWrite({ ...result, role: "floor" }, known)).toEqual(
      new Map(),
    );
  });

  it("refuses a capture name that is no captured fixture", () => {
    expect(() =>
      marksToWrite({ ...result, captures: { "../README.md": "same" } }, known),
    ).toThrow("not a captured fixture: ../README.md");
  });

  it("refuses a result with no captures", () => {
    expect(() => marksToWrite(ceilingMerge, known)).toThrow(
      "gate result names no captures",
    );
  });

  it.each([
    ["a list", ["apm-install-ok.txt"]],
    ["a capture result that is not a string", { "apm-install-ok.txt": 7 }],
  ])("refuses captures given as %s", (_, captures) => {
    expect(() => marksToWrite({ ...result, captures }, known)).toThrow(
      "gate result names no captures",
    );
  });
});
