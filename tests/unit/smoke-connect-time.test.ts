import { describe, expect, it } from "vitest";
import { spread } from "../../scripts/smoke-connect-time.mjs";

describe("spread of the connect times", () => {
  it("takes the middle run and both ends, in any order", () => {
    expect(spread([1100, 900, 5000])).toEqual({
      median: 1100,
      min: 900,
      max: 5000,
    });
  });

  it("takes the mean of the two middle runs of an even count", () => {
    expect(spread([10, 2, 4, 7])).toEqual({ median: 5.5, min: 2, max: 10 });
  });
});
