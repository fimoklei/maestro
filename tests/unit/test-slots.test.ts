import { describe, expect, it } from "vitest";
import { needsTestSlot, testSlotCount } from "../../scripts/lib/test-slots.mjs";

const GB = 1024 ** 3;
const vitest = "C:\\repo\\node_modules\\vitest\\vitest.mjs";

describe("testSlotCount", () => {
  it("allows two runs at once on a 16 GB computer", () => {
    expect(testSlotCount(15.9 * GB)).toBe(2);
  });

  it("allows one run on a small computer", () => {
    expect(testSlotCount(4 * GB)).toBe(1);
  });

  it("allows more runs on a computer with more memory", () => {
    expect(testSlotCount(64 * GB)).toBe(8);
  });
});

describe("needsTestSlot", () => {
  const run = {
    env: {},
    argv: ["node", vitest, "run", "one.test.ts"],
    interactive: true,
  };

  it("queues a run started straight from vitest", () => {
    expect(needsTestSlot(run)).toBe(true);
  });

  it("queues a run of the related tests", () => {
    expect(
      needsTestSlot({ ...run, argv: ["node", vitest, "related", "--run"] }),
    ).toBe(true);
  });

  it("queues an agent's run that names no command", () => {
    expect(
      needsTestSlot({ ...run, argv: ["node", vitest], interactive: false }),
    ).toBe(true);
  });

  it("lets watch mode through, which would keep its slot all day", () => {
    expect(needsTestSlot({ ...run, argv: ["node", vitest] })).toBe(false);
  });

  it("lets CI through", () => {
    expect(needsTestSlot({ ...run, env: { CI: "true" } })).toBe(false);
  });

  it("lets a run inside a queued run through", () => {
    expect(needsTestSlot({ ...run, env: { MAESTRO_TEST_SLOT: "1" } })).toBe(
      false,
    );
  });

  it("lets another tool that reads the vitest config through", () => {
    expect(
      needsTestSlot({
        ...run,
        argv: ["node", "/repo/node_modules/knip/bin/knip.js"],
        interactive: false,
      }),
    ).toBe(false);
  });
});
