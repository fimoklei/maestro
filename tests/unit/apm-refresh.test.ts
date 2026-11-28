import { describe, expect, it } from "vitest";
import { fixturesToCommit } from "../../scripts/apm-refresh.mjs";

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
});
