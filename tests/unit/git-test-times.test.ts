import { describe, expect, it } from "vitest";
import { secondsInLog, updatedTimes } from "../../scripts/git-test-times.mjs";

const ESC = "^[";
const line = (job: string, lane: string, file: string, ms: number) =>
  `${job}\tTest\t2026-12-30T08:02:49.1902027Z  ${ESC}[32m✓${ESC}[39m ${ESC}[30m${ESC}[45m ${lane} ${ESC}[49m${ESC}[39m ${file} ${ESC}[2m(${ESC}[22m${ESC}[2m11 tests${ESC}[22m${ESC}[2m)${ESC}[22m${ESC}[33m ${ms}${ESC}[2mms${ESC}[22m${ESC}[39m`;

describe("secondsInLog", () => {
  it("reads the seconds of each git test file from the Windows git jobs", () => {
    const log = [
      line("test-windows-git (4/6)", "git", "connect-clone.test.ts", 9983),
      line("test-windows-git (2/6)", "git", "scaffold.test.ts", 63584),
      line("test (git)", "git", "scaffold.test.ts", 4100),
      line("test-windows (1/2)", "core", "drift.test.ts", 300),
      "test-windows-git (2/6)\tTest\t2026-12-30T08:02:49Z  Tests  52 passed",
    ].join("\r\n");

    expect(secondsInLog(log)).toEqual({
      "connect-clone.test.ts": 10,
      "scaffold.test.ts": 63.6,
    });
  });

  it("gives a very short file a time above zero", () => {
    const log = line("test-windows-git (1/6)", "git", "direct-git.test.ts", 12);

    expect(secondsInLog(log)).toEqual({ "direct-git.test.ts": 0.1 });
  });
});

describe("updatedTimes", () => {
  it("takes the measured time, keeps an unmeasured one and drops a deleted file", () => {
    const times = updatedTimes({
      recorded: { "b.test.ts": 5, "a.test.ts": 12.3, "gone.test.ts": 8 },
      measured: { "a.test.ts": 63.6, "gone.test.ts": 9 },
      files: ["new.test.ts", "b.test.ts", "a.test.ts"],
    });

    expect(Object.entries(times)).toEqual([
      ["a.test.ts", 63.6],
      ["b.test.ts", 5],
    ]);
  });
});
