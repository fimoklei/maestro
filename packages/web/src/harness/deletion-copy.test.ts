import { describe, expect, it } from "vitest";
import { plainText } from "../ui/phrase";
import { DELETION_COPY } from "./deletion-copy";

describe("the Delete dialog's words", () => {
  it("says the targets keep a deleted skill until each one is updated", () => {
    expect(plainText(DELETION_COPY.skill.keeps("tdd"))).toBe(
      "Your targets keep the skill until you update the targets to the new release.",
    );
  });
});
