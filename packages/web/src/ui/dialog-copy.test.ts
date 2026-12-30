import { describe, it } from "vitest";
import { type CopyExample, expectCopyCatalogue } from "../copy-catalogue";
import { CANCEL, CLOSE, WRITTEN_TO } from "./dialog-copy";

const CATALOGUE: readonly CopyExample[] = [
  ["Leave control · before the action", CANCEL],
  ["Leave control · after the action", CLOSE],
  ["Written to", WRITTEN_TO],
];

describe("Dialog copy", () => {
  it("renders every variant as its catalogue lists it", async () => {
    await expectCopyCatalogue(CATALOGUE);
  });
});
