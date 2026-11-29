import { describe, expect, it } from "vitest";
import { fileChanges } from "../../scripts/apm-fixture-commit.mjs";

const contents = new Map([
  ["tests/fixtures/apm-install-ok.txt", "aW5zdGFsbGVk"],
  ["tests/fixtures/README.md", "bWFya3M="],
]);
const read = (path: string) => contents.get(path) ?? "";

describe("fileChanges", () => {
  it("adds every changed or new fixture with its contents, and deletes a removed one", () => {
    const staged = [
      "M\ttests/fixtures/apm-install-ok.txt",
      "A\ttests/fixtures/README.md",
      "D\ttests/fixtures/apm-old.txt",
      "",
    ].join("\n");

    expect(fileChanges(staged, read)).toEqual({
      additions: [
        { path: "tests/fixtures/apm-install-ok.txt", contents: "aW5zdGFsbGVk" },
        { path: "tests/fixtures/README.md", contents: "bWFya3M=" },
      ],
      deletions: [{ path: "tests/fixtures/apm-old.txt" }],
    });
  });

  it("returns no change when nothing is staged", () => {
    expect(fileChanges("", read)).toBeNull();
  });

  it("refuses a staged path outside the fixtures", () => {
    expect(() => fileChanges("M\t.github/workflows/ci.yml\n", read)).toThrow(
      "not a fixture: .github/workflows/ci.yml",
    );
  });
});
