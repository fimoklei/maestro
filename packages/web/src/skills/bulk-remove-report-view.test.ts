import type { BulkRemoveReport, DeployTarget } from "@maestro/core";
import { describe, expect, it } from "vitest";
import { SKILL_MARKS } from "../deploy-state/skill-mark";
import { bulkRemoveReportView } from "./bulk-remove-report-view";

const repo = (name: string): DeployTarget => ({
  kind: "repo",
  repoPath: `/dev/${name}`,
});

describe("bulkRemoveReportView", () => {
  it("keeps the targets left alone in the confirmation's order", () => {
    const names = ["alpha", "beta", "gamma", "delta", "epsilon"];
    const refused: BulkRemoveReport["refused"] = [
      { target: repo("alpha"), reason: "repo-not-registered" },
      { target: repo("beta"), reason: "deployed-diverged-from-lock" },
      { target: repo("gamma"), reason: "no-supported-tool" },
      { target: repo("delta"), reason: "deployed-diverged-from-lock" },
      { target: repo("epsilon"), reason: "repo-not-registered" },
    ];

    const view = bulkRemoveReportView({
      targets: names.map((name) => ({
        target: repo(name),
        label: name,
        version: "v1.0.0",
        mark: SKILL_MARKS["local-edits"],
        refusal: null,
      })),
      report: {
        name: "tdd",
        removed: [],
        refused: [...refused].reverse(),
        failed: [],
      },
    });

    expect(
      view?.kind === "report" ? view.leftAlone.map((row) => row.label) : [],
    ).toEqual(names);
  });
});
