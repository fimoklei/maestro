import { describe, expect, it } from "vitest";
import { type CopyExample, expectCopyCatalogue } from "../copy-catalogue";
import { unselectedControls } from "../test-utils";
import * as inventoryCopy from "./inventory-copy";
import {
  INVENTORY_NOT_READ,
  inventoryNotRead,
  LOADING_INVENTORY_CONNECTION,
  targetCount,
} from "./inventory-copy";

const CATALOGUE: readonly CopyExample[] = [
  ["Loading the Inventory connection", LOADING_INVENTORY_CONNECTION],
  ["Inventory not read · Skills", INVENTORY_NOT_READ],
  ["Inventory not read · Prompts", inventoryNotRead("Prompts")],
  ["Target count · one", targetCount(1)],
  ["Target count · several", targetCount(3)],
];

describe("Inventory copy", () => {
  it("renders every variant as its catalogue lists it", async () => {
    await expectCopyCatalogue(CATALOGUE);
  });

  it("states the failed Inventory read as an error", () => {
    expect(inventoryNotRead("Skills").level).toBe("error");
  });
});

describe("Inventory copy that names a control", () => {
  const sentences: [string, string][] = [];
  for (const [name, value] of Object.entries(inventoryCopy)) {
    if (typeof value === "string") sentences.push([name, value]);
    else if (typeof value === "object")
      for (const [field, text] of Object.entries(value))
        if (typeof text === "string")
          sentences.push([`${name}.${field}`, text]);
  }

  it.each(sentences)(
    "names every control in %s as select {Control}",
    (_name, text) => {
      expect(unselectedControls(text)).toEqual([]);
    },
  );
});
