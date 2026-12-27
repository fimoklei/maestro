import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  parseApmRange,
  readApmRange,
  withReadmeRange,
} from "../../scripts/apm-range.mjs";

describe("parseApmRange", () => {
  it("reads the floor and the ceiling", () => {
    expect(
      parseApmRange(
        '{"floor":"0.38.1","ceiling":"0.39.1","sourceRead":"0.39.1"}',
      ),
    ).toEqual({ floor: "0.38.1", ceiling: "0.39.1" });
  });

  it.each([
    ['{"floor":"0.38","ceiling":"0.39.1"}', "floor"],
    ['{"floor":"0.38.1","ceiling":"0.39.1; rm -rf /"}', "ceiling"],
    ['{"floor":"0.38.1"}', "ceiling"],
    ['{"floor":7,"ceiling":"0.39.1"}', "floor"],
    ["null", "floor"],
  ])("refuses %s", (text, key) => {
    expect(() => parseApmRange(text)).toThrow(
      `apm-range.json: "${key}" is not a version number`,
    );
  });

  it("refuses a file that is not JSON", () => {
    expect(() => parseApmRange("floor: 0.38.1")).toThrow(
      "apm-range.json is not JSON",
    );
  });
});

describe("withReadmeRange", () => {
  const range = { floor: "0.39.1", ceiling: "0.41.0" };

  it("sets the range in the requirements line and keeps the rest", () => {
    expect(
      withReadmeRange(
        "- git\n- APM 0.38.1 to 0.40.3. The start script warns.\n",
        range,
      ),
    ).toBe("- git\n- APM 0.39.1 to 0.41.0. The start script warns.\n");
  });

  it.each([
    ["no range", "- APM, any version.\n"],
    ["two ranges", "- APM 0.39.1 to 0.40.3.\n- APM 0.39.1 to 0.40.3.\n"],
  ])("refuses a readme with %s", (_, readme) => {
    expect(() => withReadmeRange(readme, range)).toThrow(
      "README.md must name the apm range once",
    );
  });
});

describe("README.md", () => {
  it("names the apm range Maestro supports", () => {
    const readme = readFileSync("README.md", "utf8");
    expect(readme).toBe(withReadmeRange(readme, readApmRange(".")));
  });
});
