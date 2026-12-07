import type { BulkRemoveReport, DeployTarget } from "@maestro/core";
import { describe, expect, it } from "vitest";
import { HttpError } from "./api/http";
import {
  deployNotice,
  removeNotice,
  retryNotice,
  updateNotice,
} from "./deploy-state/notice-copy";
import type { RefusalCode } from "./deploy-state/remove-preflight-view";
import { SKILL_MARKS, type SkillMark } from "./deploy-state/skill-mark";
import { driftViewModel } from "./drift/drift-view-model";
import { skillDeployments } from "./inventory/skill-deployments";
import { bulkRemoveDialogView } from "./skills/bulk-remove-dialog-view";
import { bulkRemoveReportView } from "./skills/bulk-remove-report-view";
import { plainText } from "./ui/phrase";

type Case = { code: RefusalCode; mark: SkillMark | null };
type Shown = { word: string; step: string | null };

const RESTORE = "First select Deploy skill to restore the released files.";
const OTHER =
  "Removing would overwrite their edits. On Deploy-state, select Import local edits first.";
const PINNED =
  "Save your changes, then restore the deployed files in your clone.";

const READINGS: [string, Case, Shown][] = [
  [
    "Local edits",
    { code: "deployed-diverged-from-lock", mark: SKILL_MARKS["local-edits"] },
    { word: "Local edits", step: RESTORE },
  ],
  [
    "Local edits without a mark",
    { code: "deployed-diverged-from-lock", mark: null },
    { word: "Local edits", step: RESTORE },
  ],
  [
    "Edits in the Harness",
    {
      code: "deployed-diverged-from-lock",
      mark: SKILL_MARKS["edits-in-harness"],
    },
    { word: "Edits in the Harness", step: RESTORE },
  ],
  [
    "Other skills have local edits",
    { code: "kept-diverged-from-lock", mark: SKILL_MARKS["up-to-date"] },
    { word: "Other skills have local edits", step: OTHER },
  ],
  [
    "Pinned per skill with Local edits",
    {
      code: "deployed-diverged-pinned-per-skill",
      mark: SKILL_MARKS["local-edits"],
    },
    { word: "Local edits", step: PINNED },
  ],
  [
    "Pinned per skill with Edits in the Harness",
    {
      code: "deployed-diverged-pinned-per-skill",
      mark: SKILL_MARKS["edits-in-harness"],
    },
    { word: "Edits in the Harness", step: PINNED },
  ],
  [
    "a refusal that isn't about local edits",
    { code: "repo-not-registered", mark: SKILL_MARKS["local-edits"] },
    { word: "Repository not registered", step: null },
  ],
];

const target: DeployTarget = { kind: "repo", repoPath: "/dev/acme-web" };
const label = "/dev/acme-web";

function bulkRemoveDialog({ code, mark }: Case): Shown | undefined {
  const view = bulkRemoveDialogView([
    {
      label,
      version: "v1.0.0",
      mark,
      preflight: {
        kind: "refused",
        code,
        notice: { label: "unused", message: "unused" },
      },
    },
  ]);
  const row = view.kind === "grouped" ? view.refused[0] : undefined;
  return row && { word: row.reason, step: row.step };
}

function bulkRemoveReport(
  outcome: "refused" | "failed",
): (each: Case) => Shown | undefined {
  return ({ code, mark }) => {
    const refused = {
      target,
      reason: code as BulkRemoveReport["refused"][number]["reason"],
    };
    const failed = {
      target,
      reason: code as BulkRemoveReport["failed"][number]["reason"],
    };
    const view = bulkRemoveReportView({
      targets: [{ target, label, version: "v1.0.0", mark }],
      report: {
        name: "tdd",
        removed: [],
        refused: outcome === "refused" ? [refused] : [],
        failed: outcome === "failed" ? [failed] : [],
      },
    });
    const shown = view?.kind === "report" ? view.leftAlone[0] : undefined;
    return shown && { word: shown.reason, step: shown.step };
  };
}

const NOT_ON_THIS_SURFACE = null;

const OWN_COPY_REFUSALS: readonly RefusalCode[] = [
  "deployed-diverged-from-lock",
  "deployed-diverged-pinned-per-skill",
];

function skillsHoverCard({
  code,
  mark,
}: Case): Shown | undefined | typeof NOT_ON_THIS_SURFACE {
  const copy =
    mark === SKILL_MARKS["local-edits"]
      ? "local-edits"
      : mark === SKILL_MARKS["edits-in-harness"]
        ? "edits-in-harness"
        : undefined;
  if (copy === undefined || !OWN_COPY_REFUSALS.includes(code)) {
    return NOT_ON_THIS_SURFACE;
  }
  const [row] = skillDeployments("tdd", [
    {
      label,
      target,
      deployed: {
        status: "ready",
        names: ["tdd"],
        skippedCount: 0,
        attentionCount: 0,
        followsRelease: false,
      },
      primitives: [{ type: "skill", name: "tdd", version: "v1.0.0", copy }],
      drift: driftViewModel({ data: { behind: [] }, isError: false }),
      pending: undefined,
      pinnedPerSkill: code === "deployed-diverged-pinned-per-skill",
    },
  ]);
  return row?.mark && { word: row.mark.word, step: row.step };
}

function singleTargetRemove({ code, mark }: Case): Shown {
  const notice = removeNotice(new HttpError(409, "unused", code), mark);
  const message = plainText(notice.message);
  return {
    word: notice.label,
    step: [RESTORE, OTHER, PINNED].includes(message) ? message : null,
  };
}

const SURFACES: Record<
  string,
  (each: Case) => Shown | undefined | typeof NOT_ON_THIS_SURFACE
> = {
  "bulk Remove dialog": bulkRemoveDialog,
  "single-target Remove": singleTargetRemove,
  "bulk Remove Report, refused": bulkRemoveReport("refused"),
  "bulk Remove Report, failed": bulkRemoveReport("failed"),
  "Skills hover card": skillsHoverCard,
};

describe("one word and one next step per local-edits reading", () => {
  it.each(READINGS)("%s reads the same on every surface", (_, each, shown) => {
    for (const [surface, read] of Object.entries(SURFACES)) {
      const seen = read(each);
      if (seen !== NOT_ON_THIS_SURFACE) {
        expect({ surface, ...seen }).toEqual({ surface, ...shown });
      }
    }
  });
});

describe("a Deploy-state notice names a local-edits refusal by its reading's word", () => {
  const refusal = (code: string) => new HttpError(409, "unused", code);
  const NOTICES: [string, string, string][] = [
    [
      "removal",
      removeNotice(refusal("deployed-diverged-from-lock"), null).label,
      "Local edits",
    ],
    [
      "removal, pinned per skill",
      removeNotice(refusal("deployed-diverged-pinned-per-skill"), null).label,
      "Local edits",
    ],
    [
      "removal, other skills edited",
      removeNotice(refusal("kept-diverged-from-lock"), null).label,
      "Other skills have local edits",
    ],
    [
      "deploy",
      deployNotice(refusal("deployed-diverged-from-lock")).label,
      "Local edits",
    ],
    [
      "Update target",
      updateNotice(refusal("deployed-diverged-from-lock")).label,
      "Local edits",
    ],
    [
      "retry",
      retryNotice(refusal("deployed-diverged-from-lock"), {
        kind: "remove",
        release: "v1.0.0",
      }).label,
      "Local edits",
    ],
  ];

  it.each(NOTICES)("%s", (_, label, word) => {
    expect(label).toBe(word);
  });
});
