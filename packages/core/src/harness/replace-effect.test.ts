import { describe, expect, it } from "vitest";
import { replaceEffect } from "./replace-effect";

describe("replaceEffect", () => {
  it.each([
    [{ nextRelease: false, clone: true }, "deleted"],
    [{ nextRelease: true, clone: true }, "replaced"],
    [{ nextRelease: true, clone: false }, "put-back"],
    [{ nextRelease: false, clone: false }, null],
  ] as const)(
    "names what replacing the item from %o does: %s",
    (holds, effect) => {
      expect(replaceEffect(holds)).toBe(effect);
    },
  );
});
