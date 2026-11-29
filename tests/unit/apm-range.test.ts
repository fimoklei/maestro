import { describe, expect, it } from "vitest";
import { parseApmRange } from "../../scripts/apm-range.mjs";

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
