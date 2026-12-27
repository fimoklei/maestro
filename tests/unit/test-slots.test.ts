import { describe, expect, it } from "vitest";
import { needsTestSlot, TEST_QUEUE } from "../../scripts/lib/test-slots.mjs";

const vitest = "C:\\repo\\node_modules\\vitest\\vitest.mjs";

const TWO_SLOWEST_MEASURED_RUNS_MS = 1_128_000;

describe("the wait for the test queue", () => {
  it("lasts longer than two full runs in front of it", () => {
    expect(TEST_QUEUE.limitMs).toBeGreaterThan(TWO_SLOWEST_MEASURED_RUNS_MS);
  });
});

describe("needsTestSlot", () => {
  const run = {
    env: {},
    argv: ["node", vitest, "run"],
    interactive: true,
    isFile: (path: string) => path.endsWith(".test.ts"),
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

  it("lets a run of test files given by name through", () => {
    expect(
      needsTestSlot({
        ...run,
        argv: [
          "node",
          vitest,
          "run",
          "--project",
          "core",
          "one.test.ts",
          "two.test.ts:12",
        ],
      }),
    ).toBe(false);
  });

  it("queues a run that also filters on a word", () => {
    expect(
      needsTestSlot({
        ...run,
        argv: ["node", vitest, "run", "one.test.ts", "copy"],
      }),
    ).toBe(true);
  });

  it("queues a run of one lane", () => {
    expect(
      needsTestSlot({
        ...run,
        argv: ["node", vitest, "run", "--project", "core"],
      }),
    ).toBe(true);
  });

  it("queues a run of the tests related to a test file", () => {
    expect(
      needsTestSlot({
        ...run,
        argv: ["node", vitest, "related", "--run", "one.test.ts"],
      }),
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
