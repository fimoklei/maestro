import { describe, it } from "vitest";
import { type CopyExample, expectCopyCatalogue } from "../copy-catalogue";
import { LINKED_REASON, REASON, TARGET_BUSY } from "./reason-copy";

const CATALOGUE: readonly CopyExample[] = [
  ["Target busy", TARGET_BUSY],
  ...Object.entries(LINKED_REASON).map(
    ([kind, reason]): CopyExample => [`Linked reason · ${kind}`, reason],
  ),
  ...Object.entries(REASON).map(
    ([code, reason]): CopyExample => [`Reason · ${code}`, reason],
  ),
];

describe("Deploy-state reasons", () => {
  it("renders every reason as its catalogue lists it", async () => {
    await expectCopyCatalogue(CATALOGUE);
  });
});
