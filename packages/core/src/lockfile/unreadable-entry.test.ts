import { describe, expect, it } from "vitest";
import { unreadableCovers } from "./unreadable-entry";

describe("unreadableCovers", () => {
  it("covers a skill an unreadable entry names", () => {
    expect(unreadableCovers([{ virtualPath: ".apm/skills/tdd" }], "tdd")).toBe(
      true,
    );
  });

  it("covers every skill when an unreadable entry cannot be named", () => {
    expect(unreadableCovers([{ virtualPath: null }], "tdd")).toBe(true);
  });

  it("leaves a skill no unreadable entry names alone", () => {
    expect(
      unreadableCovers([{ virtualPath: ".apm/skills/other" }], "tdd"),
    ).toBe(false);
  });
});
