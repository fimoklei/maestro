import { describe, expect, it } from "vitest";
import { type CopyExample, expectCopyCatalogue } from "../copy-catalogue";
import { keyHint } from "./data-table-copy";

const hint = (keys: Parameters<typeof keyHint>[0]) => keyHint(keys) ?? "";

const CATALOGUE: readonly CopyExample[] = [
  [
    "Key hint · checks rows, checks all, opens the row menu",
    hint({ checksRows: true, checksAll: true, opensMenu: true }),
  ],
  [
    "Key hint · checks rows only",
    hint({ checksRows: true, checksAll: false, opensMenu: false }),
  ],
  [
    "Key hint · opens the row menu only",
    hint({ checksRows: false, checksAll: false, opensMenu: true }),
  ],
];

describe("keyHint", () => {
  it("renders every variant as its catalogue lists it", async () => {
    await expectCopyCatalogue(CATALOGUE);
  });

  it("says nothing where no key applies", () => {
    expect(
      keyHint({ checksRows: false, checksAll: false, opensMenu: false }),
    ).toBeNull();
  });
});
