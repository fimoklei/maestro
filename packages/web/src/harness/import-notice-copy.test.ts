import { describe, it } from "vitest";
import { type CopyExample, expectCopyCatalogue } from "../copy-catalogue";
import { localEditsProblem } from "./import-notice-copy";
import { LOCAL_EDITS_REFUSALS } from "./server-codes-fixture";

const CATALOGUE: readonly CopyExample[] = LOCAL_EDITS_REFUSALS.map(
  (refusal): CopyExample => [
    `Import local edits refused · ${refusal}`,
    localEditsProblem(refusal),
  ],
);

describe("Import local edits refusals", () => {
  it("renders every variant as its catalogue lists it", async () => {
    await expectCopyCatalogue(CATALOGUE);
  });
});
