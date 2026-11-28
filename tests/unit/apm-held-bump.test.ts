import { describe, expect, it } from "vitest";
import {
  commentBody,
  MARKER,
  nextStep,
  readLeg,
  runsToRetry,
} from "../../scripts/apm-held-bump.mjs";

const leg = (verdict: "merge" | "decision-needed" | "inconclusive" | null) => ({
  version: "0.39.1",
  role: "ceiling" as const,
  verdict,
  summary: [],
});

describe("nextStep", () => {
  it("clears the hold when every leg merges", () => {
    expect(nextStep({ legs: [leg("merge"), leg("merge")], attempt: 1 })).toBe(
      "clear",
    );
  });

  it("holds when a leg needs a decision", () => {
    expect(
      nextStep({ legs: [leg("merge"), leg("decision-needed")], attempt: 1 }),
    ).toBe("hold");
  });

  it("holds a decision over an inconclusive leg", () => {
    expect(
      nextStep({
        legs: [leg("inconclusive"), leg("decision-needed")],
        attempt: 1,
      }),
    ).toBe("hold");
  });

  it("retries an inconclusive run on its first three attempts", () => {
    for (const attempt of [1, 2, 3])
      expect(nextStep({ legs: [leg("inconclusive")], attempt })).toBe("retry");
  });

  it("holds the fourth inconclusive attempt", () => {
    expect(nextStep({ legs: [leg("inconclusive")], attempt: 4 })).toBe("hold");
  });

  it("does nothing when a leg gave no verdict and none needs a decision", () => {
    expect(nextStep({ legs: [leg("merge"), leg(null)], attempt: 1 })).toBe(
      "none",
    );
  });
});

const ceiling = { version: "0.39.1", role: "ceiling" as const };
const verdictFile = (fields: object) =>
  JSON.stringify({ role: "ceiling", verdict: "merge", summary: [], ...fields });

describe("readLeg", () => {
  it("reads the verdict and summary lines the gate wrote", () => {
    const text = verdictFile({
      verdict: "decision-needed",
      summary: [
        { kind: "canary failed", name: "apm-canary > resolves" },
        { kind: "unread fixture changed", name: "apm-b.txt" },
      ],
    });

    expect(readLeg(ceiling, text)).toEqual({
      ...ceiling,
      verdict: "decision-needed",
      summary: [
        { kind: "canary failed", name: "apm-canary > resolves" },
        { kind: "unread fixture changed", name: "apm-b.txt" },
      ],
    });
  });

  it("gives no verdict for a leg that wrote no file", () => {
    expect(readLeg(ceiling, null)).toEqual({
      ...ceiling,
      verdict: null,
      summary: [],
    });
  });

  it("gives no verdict for a file that is not JSON", () => {
    expect(readLeg(ceiling, "apm says hi").verdict).toBeNull();
  });

  it("gives no verdict for an unknown verdict", () => {
    expect(
      readLeg(ceiling, verdictFile({ verdict: "ship" })).verdict,
    ).toBeNull();
  });

  it("gives no verdict for a file written by the other leg", () => {
    expect(readLeg(ceiling, verdictFile({ role: "floor" })).verdict).toBeNull();
  });

  it("drops the whole leg when a summary line is not a gate line", () => {
    const text = verdictFile({
      verdict: "decision-needed",
      summary: [
        { kind: "canary failed", name: "a" },
        "Error: token ghp_secret leaked",
      ],
    });

    expect(readLeg(ceiling, text)).toEqual({
      ...ceiling,
      verdict: null,
      summary: [],
    });
  });

  it("drops the whole leg when a summary line names an unknown kind", () => {
    const text = verdictFile({
      verdict: "decision-needed",
      summary: [{ kind: "token leaked", name: "ghp_secret" }],
    });

    expect(readLeg(ceiling, text).verdict).toBeNull();
  });

  it("drops the whole leg when a summary line breaks out of a code span", () => {
    const text = verdictFile({
      verdict: "decision-needed",
      summary: [{ kind: "test failed", name: "a `b`" }],
    });

    expect(readLeg(ceiling, text).verdict).toBeNull();
  });
});

describe("commentBody", () => {
  const runUrl = "https://github.com/o/r/actions/runs/7";

  it("names each failed line per apm version, behind the hidden marker", () => {
    const body = commentBody({
      runUrl,
      legs: [
        { version: "0.38.1", role: "floor", verdict: "merge", summary: [] },
        {
          version: "0.39.1",
          role: "ceiling",
          verdict: "decision-needed",
          summary: [
            { kind: "canary failed", name: "apm-canary > resolves" },
            { kind: "unread fixture changed", name: "apm-b.txt" },
          ],
        },
      ],
    });

    expect(body).toBe(
      [
        "<!-- maestro:apm-held-bump -->",
        "## apm bump held",
        "",
        "| apm | Leg | Verdict |",
        "| --- | --- | --- |",
        "| 0.38.1 | floor | merge |",
        "| 0.39.1 | ceiling | decision-needed |",
        "",
        "### apm 0.39.1 (ceiling)",
        "",
        "- canary failed: `apm-canary > resolves`",
        "- unread fixture changed: `apm-b.txt`",
        "",
        `Captures: the artefacts of [this run](${runUrl}).`,
        "",
      ].join("\n"),
    );
    expect(body.startsWith(MARKER)).toBe(true);
  });

  it("names the throttled captures of a held inconclusive leg and a leg with no verdict", () => {
    const body = commentBody({
      runUrl,
      legs: [
        { version: "0.38.1", role: "floor", verdict: null, summary: [] },
        {
          version: "0.39.1",
          role: "ceiling",
          verdict: "inconclusive",
          summary: [{ kind: "capture throttled", name: "apm-a.txt" }],
        },
      ],
    });

    expect(body).toContain("| 0.38.1 | floor | no verdict |");
    expect(body).toContain("| 0.39.1 | ceiling | inconclusive |");
    expect(body).toContain("- capture throttled: `apm-a.txt`");
  });
});

describe("runsToRetry", () => {
  const run = {
    id: 7,
    attempt: 2,
    status: "completed",
    conclusion: "failure",
    artifactNames: ["apm-verdict-0.39.1", "apm-retry-2"],
  };

  it("retries a failed run whose latest attempt asked for a retry", () => {
    expect(runsToRetry([run])).toEqual([7]);
  });

  it("leaves a run whose retry mark belongs to an earlier attempt", () => {
    expect(runsToRetry([{ ...run, attempt: 3 }])).toEqual([]);
  });

  it("leaves a run that is still going or did not fail", () => {
    expect(
      runsToRetry([
        { ...run, status: "in_progress", conclusion: null },
        { ...run, conclusion: "success" },
        { ...run, conclusion: "cancelled" },
      ]),
    ).toEqual([]);
  });
});
