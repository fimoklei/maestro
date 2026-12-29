import type { BulkDeployReport } from "@maestro/core";
import { describe, expect, it } from "vitest";
import { bulkDeployReportView } from "./bulk-deploy-report-view";

const ran = (
  outcome: Pick<BulkDeployReport, "deployed" | "attention" | "failed">,
): BulkDeployReport => ({ target: { kind: "global" }, ...outcome });

const headingOf = (report: BulkDeployReport, skippedClean: string[]) => {
  const view = bulkDeployReportView({
    report,
    globalFolders: [],
    skippedClean,
    redeployed: [],
    retried: null,
    landedByRetry: null,
    reread: null,
    targetLabel: "Global",
    requestFailed: false,
    heldRun: null,
  });
  return view.tone === "ran" ? view.heading : null;
};

describe("the Report's tried count", () => {
  it("leaves skills already up to date out of a run that only failed", () => {
    const report = ran({
      deployed: [],
      attention: [],
      failed: [{ error: "deploy-failed", names: ["tdd"] }],
    });

    expect(headingOf(report, ["grilling", "docs"])).toBe(
      "Deployed 0 of 1 skill to Global",
    );
  });

  it("counts only the skill the run deployed beside skills already up to date", () => {
    const report = ran({
      deployed: [{ name: "tdd", version: "v1.0.0" }],
      attention: [],
      failed: [],
    });

    expect(headingOf(report, ["grilling", "docs"])).toBe(
      "Deployed 1 of 1 skill to Global",
    );
  });

  it("says every skill is already up to date when the run tried none", () => {
    const report = ran({ deployed: [], attention: [], failed: [] });

    expect(headingOf(report, ["grilling", "docs"])).toBe(
      "Every skill is already up to date on Global",
    );
  });

  it("counts every tried skill when none was up to date", () => {
    const report = ran({
      deployed: [
        { name: "tdd", version: "v1.0.0" },
        { name: "docs", version: "v1.0.0" },
      ],
      attention: [],
      failed: [],
    });

    expect(headingOf(report, [])).toBe("Deployed 2 of 2 skills to Global");
  });
});

describe("a skill only Written to names", () => {
  it("counts as stopped halfway, so a refused skill beside it keeps its row", () => {
    const view = bulkDeployReportView({
      report: {
        ...ran({
          deployed: [],
          attention: [],
          failed: [{ error: "auth-required", names: ["tdd"] }],
        }),
        report: {
          release: "v1.0.0",
          places: [
            {
              tool: "claude",
              path: "~/.claude/skills",
              detected: true,
              skills: [
                { name: "tdd", state: "refused", reason: "auth-required" },
                { name: "docs", state: "missing" },
              ],
            },
          ],
        },
      },
      globalFolders: [],
      skippedClean: ["docs"],
      redeployed: [],
      retried: null,
      landedByRetry: null,
      reread: null,
      targetLabel: "Global",
      requestFailed: false,
      heldRun: null,
    });

    expect(view).toEqual(expect.objectContaining({ stoppedHalfway: true }));
  });
});

describe("a skipped skill whose local edits held a Global run", () => {
  const written = (name: string) => ({ name, state: "written" as const });
  const heldRun: BulkDeployReport = {
    target: { kind: "global" },
    deployed: [],
    attention: [
      {
        name: "code-review",
        error: "deployed-diverged-from-lock",
        forceable: true,
        copyReceipt: "a".repeat(64),
        blockingCopies: [
          {
            name: "commit-message",
            verdict: "local-edits",
            folders: ["~/.claude/skills"],
          },
        ],
      },
    ],
    failed: [],
    report: {
      release: "v1.0.0",
      places: [
        {
          tool: "claude",
          path: "~/.claude/skills",
          detected: true,
          skills: [
            {
              name: "code-review",
              state: "refused",
              reason: "deployed-diverged-from-lock",
            },
          ],
        },
      ],
    },
  };
  const deployedAgain: BulkDeployReport = {
    target: { kind: "global" },
    deployed: [{ name: "code-review", version: "v1.0.0" }],
    attention: [],
    failed: [],
    report: {
      release: "v1.0.0",
      places: [
        {
          tool: "claude",
          path: "~/.claude/skills",
          detected: true,
          skills: [written("code-review"), written("commit-message")],
        },
      ],
    },
  };

  it("reads as deployed once Deploy again wrote it", () => {
    const view = bulkDeployReportView({
      report: deployedAgain,
      globalFolders: [],
      skippedClean: ["commit-message"],
      redeployed: [],
      retried: null,
      landedByRetry: null,
      reread: null,
      targetLabel: "Global",
      requestFailed: false,
      heldRun,
    });

    expect(view).toEqual(
      expect.objectContaining({
        heading: "Deployed 2 of 2 skills to Global",
        deployed: [
          { name: "code-review", version: "v1.0.0" },
          { name: "commit-message", version: "v1.0.0" },
        ],
        skipped: [],
      }),
    );
  });
});
