import { describe, expect, it } from "vitest";
import {
  needsTestSlot,
  testQueue,
  waitLimit,
} from "../../scripts/lib/test-slots.mjs";

const vitest = "C:\\repo\\node_modules\\vitest\\vitest.mjs";

const TWO_SLOWEST_MEASURED_RUNS_MS = 1_128_000;

describe("the slots of the test queue", () => {
  it("let two runs start at once on a Mac", () => {
    expect(new Set(testQueue("darwin").ports).size).toBe(2);
  });

  it("let one run start at a time on Windows", () => {
    expect(testQueue("win32").ports).toHaveLength(1);
  });
});

describe("the wait for the test queue", () => {
  it("lasts longer than two full runs in front of it", () => {
    expect(testQueue("win32").limitMs).toBeGreaterThan(
      TWO_SLOWEST_MEASURED_RUNS_MS,
    );
  });
});

describe("the wait of a run with a deadline", () => {
  const limitMs = 1_800_000;
  const now = 1_000_000;

  it("keeps the full wait without a deadline", () => {
    expect(waitLimit({ env: {}, limitMs, now })).toEqual({
      limitMs,
      givesUp: false,
    });
  });

  it("ends early enough to leave the tests four minutes", () => {
    const env = { VERIFY_DEADLINE_MS: String(now + 600_000) };

    expect(waitLimit({ env, limitMs, now })).toEqual({
      limitMs: 360_000,
      givesUp: true,
    });
  });

  it("does not wait when less than four minutes are left", () => {
    const env = { VERIFY_DEADLINE_MS: String(now + 60_000) };

    expect(waitLimit({ env, limitMs, now })).toEqual({
      limitMs: 0,
      givesUp: true,
    });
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
