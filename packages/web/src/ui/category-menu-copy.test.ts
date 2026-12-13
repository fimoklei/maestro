import { describe, it } from "vitest";
import { type CopyExample, expectCopyCatalogue } from "../copy-catalogue";
import {
  ADD_CATEGORY,
  NO_CATEGORY,
  SEARCH_CATEGORIES,
} from "./category-menu-copy";

const CATALOGUE: readonly CopyExample[] = [
  ["No category", NO_CATEGORY],
  ["Search categories", SEARCH_CATEGORIES],
  ["Add category", ADD_CATEGORY],
];

describe("category menu copy", () => {
  it("renders every variant as its catalogue lists it", async () => {
    await expectCopyCatalogue(CATALOGUE);
  });
});
