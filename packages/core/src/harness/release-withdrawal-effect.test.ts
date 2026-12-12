import { describe, expect, it } from "vitest";
import {
  movedChangeOf,
  releaseWithdrawalEffect,
} from "./release-withdrawal-effect";

const absent = null;

describe("releaseWithdrawalEffect", () => {
  it.each([
    ["takes-out", { latest: absent, next: "added" }],
    ["reverts", { latest: "released", next: "edited" }],
    ["brings-back", { latest: "released", next: absent }],
  ] as const)("names %s for one name", (effect, held) => {
    expect(releaseWithdrawalEffect([held])).toBe(effect);
  });

  it.each([
    ["absent from both releases", { latest: absent, next: absent }],
    ["the same in both releases", { latest: "same", next: "same" }],
  ] as const)("names no effect for one name %s", (_, held) => {
    expect(releaseWithdrawalEffect([held])).toBeNull();
  });

  it("names renames-back where the new name is added and the old one deleted", () => {
    expect(
      releaseWithdrawalEffect([
        { latest: absent, next: "renamed" },
        { latest: "released", next: absent },
      ]),
    ).toBe("renames-back");
  });

  it.each([
    [
      "the new name is in the latest release",
      { latest: "older", next: "renamed" },
      { latest: "released", next: absent },
    ],
    [
      "the old name is still in the next release",
      { latest: absent, next: "renamed" },
      { latest: "released", next: "released" },
    ],
    [
      "the new name is absent from the next release",
      { latest: absent, next: absent },
      { latest: "released", next: absent },
    ],
  ] as const)("names no effect for a rename where %s", (_, renamed, old) => {
    expect(releaseWithdrawalEffect([renamed, old])).toBeNull();
  });

  it("names no effect without a name", () => {
    expect(releaseWithdrawalEffect([])).toBeNull();
  });
});

describe("movedChangeOf", () => {
  it.each([
    ["takes-out", "addition"],
    ["reverts", "edit"],
    ["brings-back", "deletion"],
    ["renames-back", "rename"],
  ] as const)("names the clone's copy after %s a %s", (effect, change) => {
    expect(movedChangeOf(effect)).toBe(change);
  });
});
