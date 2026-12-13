import { describe, it } from "vitest";
import { type CopyExample, expectCopyCatalogue } from "../copy-catalogue";
import { heldDeployNotice } from "./held-deploy-copy";

const CATALOGUE: readonly CopyExample[] = [
  [
    "Local edits · one edited skill held back one other",
    heldDeployNotice({
      edited: ["commit-message"],
      held: ["code-review", "commit-message"],
    }),
  ],
  [
    "Local edits · a deployed skill's edits held a run it was not part of",
    heldDeployNotice({ edited: ["commit-message"], held: ["code-review"] }),
  ],
  [
    "Local edits · every held skill has edits",
    heldDeployNotice({ edited: ["commit-message"], held: ["commit-message"] }),
  ],
  [
    "Local edits · several edited and held-back skills",
    heldDeployNotice({
      edited: ["code-review", "commit-message"],
      held: ["code-review", "commit-message", "docs", "tdd"],
    }),
  ],
];

describe("the Local edits block of a held deploy", () => {
  it("renders every variant as its catalogue lists it", async () => {
    await expectCopyCatalogue(CATALOGUE);
  });
});
