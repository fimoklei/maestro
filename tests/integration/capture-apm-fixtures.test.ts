import { describe, expect, it } from "vitest";
import {
  inParallel,
  normalizeHome,
  sandboxChains,
} from "../../scripts/apm-record.mjs";
import {
  exitChanges,
  markRows,
  recordedExits,
  verdict,
  withExits,
} from "../../scripts/capture-apm-fixtures.mjs";

describe("sandboxChains", () => {
  it("keeps a row that shares its sandbox in the chain of the row before it", () => {
    const rows = [
      { name: "a" },
      { name: "b", sameSandbox: true },
      { name: "c", sameSandbox: true },
      { name: "d" },
    ];

    expect(
      sandboxChains(rows).map((chain) => chain.map((row) => row.name)),
    ).toEqual([["a", "b", "c"], ["d"]]);
  });
});

describe("inParallel", () => {
  it("returns each result in item order and runs at most the limit at once", async () => {
    let running = 0;
    let peak = 0;
    const work = async (item: number) => {
      running += 1;
      peak = Math.max(peak, running);
      await new Promise((done) => setTimeout(done, (5 - item) * 2));
      running -= 1;
      return item * 10;
    };

    expect(await inParallel([1, 2, 3, 4, 5], 2, work)).toEqual([
      10, 20, 30, 40, 50,
    ]);
    expect(peak).toBe(2);
  });
});

describe("normalizeHome", () => {
  it("replaces the sandbox home and its dash-encoded form", () => {
    const home = "/private/tmp/apm-cap.Ab12/h3";
    const text =
      "[*] Updated /private/tmp/apm-cap.Ab12/h3/repo/apm.yml\n" +
      "cache -private-tmp-apm-cap.Ab12-h3-repo\n";

    expect(normalizeHome(text, home)).toBe(
      "[*] Updated /Users/dev/repo/apm.yml\ncache -Users-dev-repo\n",
    );
  });
});

describe("verdict", () => {
  const capture = { text: "[+] done\n", exit: 0, expectedExit: 0 };

  it("is new when no fixture is committed", () => {
    expect(verdict({ ...capture, committed: null })).toBe("new");
  });

  it("is throttled when the capture holds the rate-limit line", () => {
    const text = "[i] GitHub API rate limit hit while checking github.com\n";

    expect(verdict({ ...capture, text, committed: text })).toBe("throttled");
  });

  it("is an exit mismatch when apm exits otherwise than recorded", () => {
    expect(verdict({ ...capture, exit: 1, committed: capture.text })).toBe(
      "exit-mismatch",
    );
  });

  it("is same when only trailing whitespace differs", () => {
    expect(verdict({ ...capture, committed: "[+] done   \n" })).toBe("same");
  });

  it("is same when the fixture opens with annotation lines", () => {
    const committed =
      "# apm 0.29.0 — why this exists\n$ apm update\n[+] done\n";

    expect(verdict({ ...capture, committed })).toBe("same");
  });

  it("is same when only apm's timing differs", () => {
    const text = "[*] Installed 1 APM dependency in 4.7s.\n";
    const committed = "[*] Installed 1 APM dependency in 4.5s.\n";

    expect(verdict({ ...capture, text, committed })).toBe("same");
  });

  it("is same when only the failure timing differs", () => {
    const text = "[x] Install failed after 6.0s.\n";
    const committed = "[x] Install failed after 5.8s.\n";

    expect(verdict({ ...capture, text, committed })).toBe("same");
  });

  it("differs when the output changed", () => {
    expect(verdict({ ...capture, committed: "[+] other\n" })).toBe("differs");
  });
});

describe("markRows", () => {
  const readme = [
    "| Fixture | Command |",
    "|---|---|",
    "| `apm-a.txt` | `apm install a` |",
    "| `apm-b.txt` ✓= | `apm install b` |",
    "| `apm-c.txt` ✚ | `apm install c` |",
    "| `apm-by-hand.txt` ✚ | by hand |",
    "",
  ].join("\n");

  it("marks each captured row by its verdict and leaves other rows alone", () => {
    const marked = markRows(
      readme,
      new Map([
        ["apm-a.txt", "same"],
        ["apm-b.txt", "differs"],
        ["apm-c.txt", "new"],
        ["apm-by-hand.txt", "exit-mismatch"],
      ]),
    );

    expect(marked.split("\n").slice(2, 6)).toEqual([
      "| `apm-a.txt` ✓= | `apm install a` |",
      "| `apm-b.txt` | `apm install b` |",
      "| `apm-c.txt` ✚ | `apm install c` |",
      "| `apm-by-hand.txt` | by hand |",
    ]);
  });
});

describe("the README's Exit column", () => {
  const readme = [
    "| Fixture | Command | Conditions | Exit | Streams |",
    "|---|---|---|---|---|",
    "| `apm-a.txt` ✓= | `apm install a` | fresh repo | 0 | out+err |",
    "| `apm-b.txt` | `apm install b` | linked folder | 1 | out+err |",
    "",
  ].join("\n");

  it("records the exit each fixture's command ends with", () => {
    expect(recordedExits(readme)).toEqual(
      new Map([
        ["apm-a.txt", 0],
        ["apm-b.txt", 1],
      ]),
    );
  });

  it("rewrites only the exits it is given", () => {
    const rewritten = withExits(readme, new Map([["apm-b.txt", 0]]));

    expect(recordedExits(rewritten)).toEqual(
      new Map([
        ["apm-a.txt", 0],
        ["apm-b.txt", 0],
      ]),
    );
    expect(rewritten.split("\n")[3]).toBe(
      "| `apm-b.txt` | `apm install b` | linked folder | 0 | out+err |",
    );
  });

  it("names each fixture whose recorded exit changed", () => {
    expect(
      exitChanges(readme, withExits(readme, new Map([["apm-b.txt", 0]]))),
    ).toEqual([{ name: "apm-b.txt", from: 1, to: 0 }]);
  });
});
