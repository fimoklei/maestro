import type {
  BulkRemoveReport,
  RemoveDeployedSkillError,
  RemovePreflightError,
} from "@maestro/core";
import { describe, expect, it } from "vitest";
import { HttpError } from "./api/http";
import { pullRequestNotice } from "./categories/pull-request-copy";
import { deployNotice, retryNotice } from "./deploy-state/notice-copy";
import { removeNotice } from "./deploy-state/removal-notice-copy";
import {
  updateNotice,
  updatePreviewNotice,
} from "./deploy-state/update-notice-copy";
import { bulkRemoveDialogView } from "./skills/bulk-remove-dialog-view";
import { bulkRemoveReportView } from "./skills/bulk-remove-report-view";

// The approved reason per server code (#1459). Every surface that names one of
// these codes reads the same words.
const APPROVED: Record<string, string> = {
  "unsupported-primitive-type": "Skills only",
  "no-supported-tool": "No supported tool",
  "lockfile-malformed": "Couldn't read the deployment record",
  "deployed-unreadable": "Couldn't read the deployed copy",
  "inventory-unreadable": "Couldn't read the Inventory",
  "preflight-failed": "Deployed files not checked",
  "ref-unresolvable": "Deployed version unknown",
  "cost-not-acknowledged": "Removal not confirmed",
  "deploy-in-progress": "Target busy",
  "remove-in-progress": "Target busy",
  "update-in-progress": "Target busy",
  "manifest-not-recognised": "Manifest not recognised",
  "manifest-legacy-entry": "Per-skill dependencies in apm.yml",
  "operation-unfinished": "Unfinished operation",
  "remove-incomplete": "Removal incomplete",
  "remove-failed": "Removal outcome unknown",
  "proposal-changed": "Pull request changed",
  "git-identity-missing": "Git author not set",
};

const FALLBACKS = new Set([
  "Deploy outcome unknown",
  "Removal outcome unknown",
  "Preview outcome unknown",
  "Update outcome unknown",
  "Pull request not confirmed",
]);

const refusal = (code: string) => new HttpError(422, "unused", code);

function noticeLabels(code: string): string[] {
  const error = refusal(code);
  const labels = [
    deployNotice(error, null, []).label,
    updatePreviewNotice(error).label,
    updateNotice(error).label,
    ...[null, 45].map(
      (update) => pullRequestNotice(error, update, null)?.label ?? "",
    ),
  ].filter((label) => label !== "" && !FALLBACKS.has(label));
  // "Removal outcome unknown" is both the fallback and remove-failed's reason.
  const removal = removeNotice(error, null).label;
  return code === "remove-failed" || !FALLBACKS.has(removal)
    ? [...labels, removal]
    : labels;
}

function reportReason(code: string): string | undefined {
  const target = { kind: "global" } as const;
  const report: BulkRemoveReport = {
    name: "tdd",
    removed: [],
    refused: [],
    // The report carries the server's code as sent, so any approved code
    // stands in; the table it reads is the one every surface shares.
    failed: [{ target, reason: code as RemoveDeployedSkillError }],
  };
  const view = bulkRemoveReportView({
    targets: [
      {
        target,
        label: "global",
        version: "v1.0.0",
        mark: null,
        refusal: null,
      },
    ],
    report,
  });
  const reason =
    view?.kind === "report" ? view.leftAlone[0]?.problem.label : "";
  // An unrecognised code falls back to itself.
  return reason === code ? undefined : reason;
}

function dialogReason(code: string): string | undefined {
  const view = bulkRemoveDialogView([
    {
      label: "global",
      version: "v1.0.0",
      mark: null,
      preflight: {
        kind: "refused",
        code: code as RemovePreflightError,
        notice: removeNotice(refusal(code), null),
      },
    },
  ]);
  const reason =
    view.kind === "grouped" ? view.refused[0]?.problem.label : undefined;
  return reason === undefined ||
    (code !== "remove-failed" && FALLBACKS.has(reason))
    ? undefined
    : reason;
}

describe("one reason per server code", () => {
  it.each(Object.entries(APPROVED))(
    "%s reads %j on every surface that names it",
    (code, label) => {
      const seen = [
        ...noticeLabels(code),
        reportReason(code),
        dialogReason(code),
      ].filter((reason) => reason !== undefined);

      expect(seen.length).toBeGreaterThan(0);
      expect(new Set(seen)).toEqual(new Set([label]));
    },
  );

  it("heads a retry blocked by a running operation Target busy", () => {
    expect(
      retryNotice(
        refusal("retry-in-progress"),
        {
          kind: "deploy",
          release: "v1.0.0",
        },
        null,
      ).label,
    ).toBe("Target busy");
  });
});
