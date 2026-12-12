import { describe, it } from "vitest";
import { type CopyExample, expectCopyCatalogue } from "../copy-catalogue";
import { ACTIONS_COLUMN_LABEL, rowActionsLabel } from "./row-menu-copy";

const CATALOGUE: readonly CopyExample[] = [
  ["Actions column", ACTIONS_COLUMN_LABEL],
  ["Row menu name", rowActionsLabel("tdd")],
];

describe("row menu copy", () => {
  it("renders every variant as its catalogue lists it", async () => {
    await expectCopyCatalogue(CATALOGUE);
  });
});
