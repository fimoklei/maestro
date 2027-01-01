import { spawnSync } from "node:child_process";
import { describe, expect, it } from "vitest";
import { unknownOptions } from "../../scripts/lib/dev-options.mjs";

describe("the options of the dev launcher", () => {
  it.each([[[]], [["--smoke"]], [["--stop"]]])("accepts %j", (args) => {
    expect(unknownOptions(args)).toEqual([]);
  });

  it("names every option it does not know", () => {
    expect(unknownOptions(["--smoke", "--help", "now"])).toEqual([
      "--help",
      "now",
    ]);
  });

  it("refuses an unknown option before it starts or stops anything", () => {
    const run = spawnSync(
      process.execPath,
      ["scripts/dev.mjs", "--stop", "--help"],
      { encoding: "utf8" },
    );

    expect(run.stderr).toContain("unknown option: --help");
    expect(run.stdout).toBe("");
    expect(run.status).toBe(1);
  });
});
