import { describe, expect, it } from "vitest";
import { HOVER_TRANSITION } from "./hover-transition";

describe("HOVER_TRANSITION", () => {
  it("keeps the hover window and the reduced-motion guard", () => {
    expect(HOVER_TRANSITION).toBe(
      "motion-safe:transition-[color,background-color,border-color] motion-safe:duration-150 motion-safe:ease-out",
    );
  });
});
