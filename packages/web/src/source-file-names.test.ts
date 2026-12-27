import { describe, expect, it } from "vitest";
import { sourceFileNames } from "./source-file-names";

describe("sourceFileNames", () => {
  it("names a nested file with / on every system", () => {
    expect(sourceFileNames(import.meta.dirname)).toContain(
      "ui/focus-origin.ts",
    );
  });
});
