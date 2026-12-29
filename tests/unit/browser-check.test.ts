import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  type BrowserSession,
  runBrowserCheck,
} from "../../scripts/browser-check.mjs";

let printed: string[];
let exitCodeBefore: typeof process.exitCode;

beforeEach(() => {
  printed = [];
  exitCodeBefore = process.exitCode;
  process.exitCode = undefined;
  vi.spyOn(console, "error").mockImplementation((line) => {
    printed.push(String(line));
  });
});

afterEach(() => {
  process.exitCode = exitCodeBefore;
  vi.restoreAllMocks();
});

function sessionThat(browse: BrowserSession["browse"]): BrowserSession {
  return { session: "maestro-test", browse, browseWithInput: () => "" };
}

describe("runBrowserCheck", () => {
  it("hands the task its session and stays silent when the task succeeds", async () => {
    let read = "";

    await runBrowserCheck(
      "cockpit:test",
      sessionThat((...args) => args.join(" ")),
      ({ session, browse }) => {
        read = `${session}: ${browse("get", "url")}`;
      },
    );

    expect(read).toBe("maestro-test: get url");
    expect(printed).toEqual([]);
    expect(process.exitCode).toBeUndefined();
  });

  it("prints the first line of a browser failure and exits with code 1", async () => {
    await runBrowserCheck(
      "cockpit:test",
      sessionThat(() => {
        throw Object.assign(new Error("Command failed"), {
          stderr: "✗ Element not found\nmore detail\n",
        });
      }),
      ({ browse }) => {
        browse("click", "button");
      },
    );

    expect(printed).toEqual([
      "[cockpit:test] agent-browser failed in session maestro-test: ✗ Element not found",
    ]);
    expect(process.exitCode).toBe(1);
  });

  it("prints what the task refuses, after the task has cleaned up", async () => {
    await runBrowserCheck(
      "cockpit:test",
      sessionThat(() => ""),
      async ({ fail }) => {
        try {
          fail("nothing matches .missing");
        } finally {
          printed.push("cleaned up");
        }
      },
    );

    expect(printed).toEqual([
      "cleaned up",
      "[cockpit:test] nothing matches .missing",
    ]);
    expect(process.exitCode).toBe(1);
  });
});
