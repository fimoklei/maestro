import { describe, expect, it } from "vitest";
import { type BandWidths, fitBand } from "./fit-band";

const PARTS: BandWidths = {
  fixed: 100,
  summary: 80,
  separator: 10,
  facts: [
    { labelled: 60, bare: 40, rank: 1 },
    { labelled: 70, bare: 50, rank: 2 },
    { labelled: 80, bare: 60, rank: 3 },
  ],
  search: { field: 240, icon: 40 },
};

const ALL = {
  labels: true,
  facts: [true, true, true],
  search: "field",
  counts: true,
};
const BARE = { ...ALL, labels: false };

describe("fitBand", () => {
  it("shows everything where everything fits", () => {
    expect(fitBand(PARTS, 640)).toEqual(ALL);
  });

  it("shows everything while the band has no width", () => {
    expect(fitBand(PARTS, null)).toEqual(ALL);
  });

  it("hides the labels first", () => {
    expect(fitBand(PARTS, 639)).toEqual(BARE);
    expect(fitBand(PARTS, 580)).toEqual(BARE);
  });

  it.each([
    [579, [false, true, true]],
    [539, [false, false, true]],
    [489, [false, false, false]],
    [420, [false, false, false]],
  ])("at %s drops whole facts in rank order", (available, facts) => {
    expect(fitBand(PARTS, available)).toEqual({ ...BARE, facts });
  });

  it("drops by rank, not by place", () => {
    const reversed = { ...PARTS, facts: [...PARTS.facts].reverse() };

    expect(fitBand(reversed, 579).facts).toEqual([true, true, false]);
  });

  it("turns the search into an icon once no fact can leave", () => {
    expect(fitBand(PARTS, 419)).toEqual({
      ...BARE,
      facts: [false, false, false],
      search: "icon",
    });
  });

  it("hides the counts and the summary word last", () => {
    expect(fitBand(PARTS, 220).counts).toBe(true);
    expect(fitBand(PARTS, 219)).toEqual({
      labels: false,
      facts: [false, false, false],
      search: "icon",
      counts: false,
    });
  });

  it("never drops a fact that has no rank", () => {
    const unranked: BandWidths = {
      ...PARTS,
      facts: [{ labelled: 60, bare: 40, rank: null }],
      search: null,
    };

    expect(fitBand(unranked, 0).facts).toEqual([true]);
  });
});
