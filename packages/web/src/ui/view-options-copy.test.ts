import { describe, it } from "vitest";
import { type CopyExample, expectCopyCatalogue } from "../copy-catalogue";
import {
  ALL,
  CLEAR_FILTERS,
  COLUMNS_LABEL,
  DISPLAY_LABEL,
  FILTER_LABEL,
  GROUP_BY_LABEL,
  NONE,
  STATUS_LABEL,
} from "./view-options-copy";

const CATALOGUE: readonly CopyExample[] = [
  ["Filter", FILTER_LABEL],
  ["Clear filters", CLEAR_FILTERS],
  ["Display", DISPLAY_LABEL],
  ["Group by", GROUP_BY_LABEL],
  ["Columns", COLUMNS_LABEL],
  ["Status", STATUS_LABEL],
  ["All", ALL],
  ["None", NONE],
];

describe("view options copy", () => {
  it("renders every variant as its catalogue lists it", async () => {
    await expectCopyCatalogue(CATALOGUE);
  });
});
