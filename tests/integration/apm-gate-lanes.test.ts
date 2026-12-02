import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const webTests = execFileSync("git", ["ls-files", "-z", "packages/web"], {
  encoding: "utf8",
})
  .split("\0")
  .filter((path) => /\.test\.tsx?$/.test(path));

describe("the apm gate's lanes", () => {
  it("leave out only web tests, and no web test reads a fixture", () => {
    expect(webTests.length).toBeGreaterThan(0);
    expect(
      webTests.filter((path) => /fixtures\//.test(readFileSync(path, "utf8"))),
    ).toEqual([]);
  });
});
