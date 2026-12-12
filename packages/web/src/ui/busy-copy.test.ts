import { describe, expect, it } from "vitest";
import { type CopyExample, expectCopyCatalogue } from "../copy-catalogue";
import {
  ACTIONS,
  type ActionKey,
  doneSentence,
  HARNESS_BUSY,
  loadedText,
  loadingText,
} from "./busy-copy";

const ACTION_KEYS = Object.keys(ACTIONS) as ActionKey[];

const CATALOGUE: readonly CopyExample[] = [
  ...ACTION_KEYS.map(
    (action): CopyExample => [`Busy label · ${action}`, ACTIONS[action].busy],
  ),
  ...ACTION_KEYS.map(
    (action): CopyExample => [
      `Done sentence · ${action}`,
      doneSentence(action, "tdd"),
    ],
  ),
  ["Done sentence · deploy · bulk", doneSentence("deploy", "12 skills")],
  ["Read announcement · loading", loadingText("Skills")],
  ["Read announcement · loaded", loadedText("Skills")],
  ["Harness busy", HARNESS_BUSY],
];

describe("busy copy", () => {
  it("renders every variant as its catalogue lists it", async () => {
    await expectCopyCatalogue(CATALOGUE);
  });

  it("carries no object in a busy label, so the control around it is not repeated", () => {
    for (const action of Object.values(ACTIONS)) {
      expect(action.busy).toMatch(/^[A-Z][a-z]+ing…$/);
    }
  });
});
