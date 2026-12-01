import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { inventorySourceFor } from "../../scripts/seed-sandbox.mjs";

describe("smoke inventory source", () => {
  const home = join("/home", "me");

  it("defaults to the harness folder in the home directory", () => {
    expect(inventorySourceFor({}, home)).toBe(join(home, "harness"));
  });

  it("takes the folder named by MAESTRO_SMOKE_INVENTORY", () => {
    expect(
      inventorySourceFor(
        { MAESTRO_SMOKE_INVENTORY: "/work/other-clone" },
        home,
      ),
    ).toBe("/work/other-clone");
  });

  it("ignores an empty MAESTRO_SMOKE_INVENTORY", () => {
    expect(inventorySourceFor({ MAESTRO_SMOKE_INVENTORY: "  " }, home)).toBe(
      join(home, "harness"),
    );
  });
});
