import { describe, expect, it } from "vitest";
import { inComparableCase } from "./letter-case";

describe("inComparableCase", () => {
  it("spells a Windows path the same in every letter case", () => {
    expect(inComparableCase("C:/USERS/Me/Work", "win32")).toBe(
      "c:/users/me/work",
    );
  });

  it.each(["darwin", "linux"] as const)(
    "leaves a path on %s as it is",
    (platform) => {
      expect(inComparableCase("/Users/Me/Work", platform)).toBe(
        "/Users/Me/Work",
      );
    },
  );
});
