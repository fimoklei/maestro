import { describe, expect, it } from "vitest";
import { type CopyExample, expectCopyCatalogue } from "../copy-catalogue";
import {
  BRANCH_FACT,
  LATEST_RELEASE_FACT,
  NEXT_RELEASE,
  NOT_RELEASED_YET,
  ORIGIN_FACT,
  ofTotal,
  originName,
  READ_AGE_NAME,
  RELEASE_FACT,
  UNKNOWN_FACT_VALUE,
} from "./band-copy";

const CATALOGUE: readonly CopyExample[] = [
  ["Origin fact", ORIGIN_FACT],
  ["Release fact", RELEASE_FACT],
  ["Latest release fact", LATEST_RELEASE_FACT],
  ["Branch fact", BRANCH_FACT],
  ["Count of the whole", ofTotal(2, 3)],
  ["Unknown fact value", UNKNOWN_FACT_VALUE],
  ["Not released yet", NOT_RELEASED_YET],
  ["The next release", NEXT_RELEASE],
  ["Read age name", READ_AGE_NAME],
];

describe("band copy", () => {
  it("renders every variant as its catalogue lists it", async () => {
    await expectCopyCatalogue(CATALOGUE);
  });

  it("names the Harness by owner and repository, without the host", () => {
    expect(originName("github.com/acme/harness")).toBe("acme/harness");
  });
});
