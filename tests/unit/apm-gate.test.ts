import { describe, expect, it } from "vitest";
import { decide } from "../../scripts/apm-gate.mjs";

const reader = { path: "src/a.test.ts", text: 'fixture("apm-a.txt")' };
const passing = {
  captures: [{ name: "apm-a.txt", result: "same", text: "out", main: "out" }],
  failedCanaries: [],
  failedTests: [],
  testFiles: [reader],
  role: "ceiling" as const,
};

describe("decide", () => {
  it("merges when every capture matches and every canary and test passed", () => {
    expect(decide(passing)).toEqual({ verdict: "merge", summary: [] });
  });

  it("needs a decision for a changed fixture no test file names", () => {
    const results = {
      ...passing,
      captures: [
        {
          name: "apm-b.txt",
          result: "differs",
          text: "new out",
          main: "old out",
        },
      ],
    };

    expect(decide(results)).toEqual({
      verdict: "decision-needed",
      summary: [{ kind: "unread fixture changed", name: "apm-b.txt" }],
    });
  });

  it("needs a decision for a fixture refreshed on the branch that still differs from main", () => {
    const results = {
      ...passing,
      captures: [
        { name: "apm-b.txt", result: "same", text: "new out", main: "old out" },
      ],
    };

    expect(decide(results)).toEqual({
      verdict: "decision-needed",
      summary: [{ kind: "unread fixture changed", name: "apm-b.txt" }],
    });
  });

  it("lets the floor leg merge a changed fixture no test file names", () => {
    const results = {
      ...passing,
      role: "floor" as const,
      captures: [
        {
          name: "apm-b.txt",
          result: "differs",
          text: "new out",
          main: "old out",
        },
      ],
    };

    expect(decide(results)).toEqual({ verdict: "merge", summary: [] });
  });

  it("merges a changed fixture that a test file names", () => {
    const results = {
      ...passing,
      captures: [
        {
          name: "apm-a.txt",
          result: "differs",
          text: "new out",
          main: "old out",
        },
      ],
    };

    expect(decide(results)).toEqual({ verdict: "merge", summary: [] });
  });

  it("needs a decision for a failed canary", () => {
    const results = { ...passing, failedCanaries: ["apm-canary > resolves"] };

    expect(decide(results)).toEqual({
      verdict: "decision-needed",
      summary: [{ kind: "canary failed", name: "apm-canary > resolves" }],
    });
  });

  it("needs a decision for a failed test", () => {
    const results = { ...passing, failedTests: ["src/a.test.ts > reads a"] };

    expect(decide(results)).toEqual({
      verdict: "decision-needed",
      summary: [{ kind: "test failed", name: "src/a.test.ts > reads a" }],
    });
  });

  it("is inconclusive when a capture was throttled", () => {
    const results = {
      ...passing,
      captures: [{ name: "apm-a.txt", result: "throttled" }],
    };

    expect(decide(results)).toEqual({
      verdict: "inconclusive",
      summary: [{ kind: "capture throttled", name: "apm-a.txt" }],
    });
  });

  it("needs a decision over inconclusive and names both", () => {
    const results = {
      ...passing,
      captures: [{ name: "apm-a.txt", result: "throttled" }],
      failedCanaries: ["apm-canary > resolves"],
    };

    expect(decide(results)).toEqual({
      verdict: "decision-needed",
      summary: [
        { kind: "canary failed", name: "apm-canary > resolves" },
        { kind: "capture throttled", name: "apm-a.txt" },
      ],
    });
  });

  it("needs a decision when apm exits otherwise than recorded", () => {
    const results = {
      ...passing,
      captures: [{ name: "apm-a.txt", result: "exit-mismatch" }],
    };

    expect(decide(results)).toEqual({
      verdict: "decision-needed",
      summary: [{ kind: "capture exit changed", name: "apm-a.txt" }],
    });
  });

  it("needs a decision when a capture could not run, without its error text", () => {
    const results = {
      ...passing,
      captures: [
        { name: "apm-a.txt", result: "error: setup failed: token ghp_x" },
      ],
    };

    expect(decide(results)).toEqual({
      verdict: "decision-needed",
      summary: [{ kind: "capture failed", name: "apm-a.txt" }],
    });
  });
});
