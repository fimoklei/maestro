import { describe, it } from "vitest";
import { type CopyExample, expectCopyCatalogue } from "../copy-catalogue";
import { CANCEL, CLOSE } from "./dialog-copy";

const CATALOGUE: readonly CopyExample[] = [
  ["Leave control · before the action", CANCEL],
  ["Leave control · after the action", CLOSE],
];

describe("Dialog copy", () => {
  it("renders every variant as its catalogue lists it", async () => {
    await expectCopyCatalogue(CATALOGUE);
  });
});
