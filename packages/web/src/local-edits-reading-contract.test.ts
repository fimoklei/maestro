import type { BulkRemoveReport, DeployTarget } from "@maestro/core";
import { describe, expect, it } from "vitest";
import { HttpError } from "./api/http";
import { deployNotice, retryNotice } from "./deploy-state/notice-copy";
import { removeNotice } from "./deploy-state/removal-notice-copy";
import { editedCopyMark } from "./deploy-state/removal-reading";
import type { RemovePreflightView } from "./deploy-state/remove-preflight-view";
import { SKILL_MARKS, type SkillMark } from "./deploy-state/skill-mark";
import { updateNotice } from "./deploy-state/update-notice-copy";
import { bulkRemoveDialogView } from "./skills/bulk-remove-dialog-view";
import { bulkRemoveReportView } from "./skills/bulk-remove-report-view";
import type { NoticeWords } from "./ui/notice";
import { plainText } from "./ui/phrase";

type RefusalCode = Extract<RemovePreflightView, { kind: "refused" }>["code"];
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
    "Edits in your clone",
    {
      code: "deployed-diverged-from-lock",
      mark: SKILL_MARKS["edits-in-harness"],
    },
    { word: "Edits in your clone", step: RESTORE },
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
    "Pinned per skill with Edits in your clone",
    {
      code: "deployed-diverged-pinned-per-skill",
      mark: SKILL_MARKS["edits-in-harness"],
    },
    { word: "Edits in your clone", step: PINNED },
  ],
  [
    "a refusal that isn't about local edits",
    { code: "repo-not-registered", mark: SKILL_MARKS["local-edits"] },
    { word: "Repository not registered", step: null },
  ],
];

const target: DeployTarget = { kind: "repo", repoPath: "/dev/acme-web" };
const label = "/dev/acme-web";

const stepIn = (message: string): string | null =>
  [RESTORE, OTHER, PINNED].find((step) => message === step) ?? null;

const read = ({ label: word, message }: NoticeWords): Shown => ({
  word,
  step: stepIn(plainText(message ?? "")),
});

function bulkRemoveDialog({ code, mark }: Case): Shown | undefined {
  const view = bulkRemoveDialogView([
    {
      label,
      version: "v1.0.0",
      mark,
      preflight: {
        kind: "refused",
        code,
        notice: removeNotice(new HttpError(409, "unused", code), mark),
      },
    },
  ]);
  const row = view.kind === "grouped" ? view.refused[0] : undefined;
  return row && read(row.problem);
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
      targets: [{ target, label, version: "v1.0.0", mark, refusal: null }],
      report: {
        name: "tdd",
        removed: [],
        refused: outcome === "refused" ? [refused] : [],
        failed: outcome === "failed" ? [failed] : [],
      },
    });
    const shown = view?.kind === "report" ? view.leftAlone[0] : undefined;
    return shown && read(shown.problem);
  };
}

function singleTargetRemove({ code, mark }: Case): Shown {
  return read(removeNotice(new HttpError(409, "unused", code), mark));
}

const SURFACES: Record<string, (each: Case) => Shown | undefined> = {
  "bulk Remove dialog": bulkRemoveDialog,
  "single-target Remove": singleTargetRemove,
  "bulk Remove Report, refused": bulkRemoveReport("refused"),
  "bulk Remove Report, failed": bulkRemoveReport("failed"),
};

describe("one word and one next step per local-edits reading", () => {
  it.each(READINGS)("%s reads the same on every surface", (_, each, shown) => {
    for (const [surface, shownOn] of Object.entries(SURFACES)) {
      expect({ surface, ...shownOn(each) }).toEqual({ surface, ...shown });
    }
  });
});

describe("a Deploy-state notice names a local-edits refusal by its reading's word", () => {
  const refusal = (code: string) => new HttpError(409, "unused", code);
  const NOTICES: [string, NoticeWords, Shown][] = [
    [
      "removal",
      removeNotice(refusal("deployed-diverged-from-lock"), null),
      { word: "Local edits", step: RESTORE },
    ],
    [
      "removal, Edits in your clone",
      removeNotice(
        refusal("deployed-diverged-from-lock"),
        SKILL_MARKS["edits-in-harness"],
      ),
      { word: "Edits in your clone", step: RESTORE },
    ],
    [
      "removal, pinned per skill",
      removeNotice(refusal("deployed-diverged-pinned-per-skill"), null),
      { word: "Local edits", step: PINNED },
    ],
    [
      "removal, pinned per skill with Edits in your clone",
      removeNotice(
        refusal("deployed-diverged-pinned-per-skill"),
        SKILL_MARKS["edits-in-harness"],
      ),
      { word: "Edits in your clone", step: PINNED },
    ],
    [
      "removal, other skills edited",
      removeNotice(refusal("kept-diverged-from-lock"), null),
      { word: "Other skills have local edits", step: OTHER },
    ],
    [
      "removal, other skills edited beside Edits in your clone",
      removeNotice(
        refusal("kept-diverged-from-lock"),
        SKILL_MARKS["edits-in-harness"],
      ),
      { word: "Other skills have local edits", step: OTHER },
    ],
    [
      "deploy",
      deployNotice(refusal("deployed-diverged-from-lock"), null, []),
      { word: "Local edits", step: null },
    ],
    [
      "deploy, Edits in your clone",
      deployNotice(
        refusal("deployed-diverged-from-lock"),
        SKILL_MARKS["edits-in-harness"],
        [],
      ),
      { word: "Edits in your clone", step: null },
    ],
    [
      "deploy of a skill whose copies read both",
      deployNotice(
        refusal("deployed-diverged-from-lock"),
        editedCopyMark(["edits-in-harness", "local-edits"]),
        [],
      ),
      { word: "Local edits", step: null },
    ],
    [
      "Update target",
      updateNotice(refusal("deployed-diverged-from-lock")),
      { word: "Local edits", step: null },
    ],
    [
      "retry",
      retryNotice(
        refusal("deployed-diverged-from-lock"),
        {
          kind: "remove",
          release: "v1.0.0",
        },
        null,
      ),
      { word: "Local edits", step: null },
    ],
    [
      "retry on a target whose worst copy reads Edits in your clone",
      retryNotice(
        refusal("deployed-diverged-from-lock"),
        { kind: "update", release: "v1.0.0" },
        editedCopyMark([undefined, "edits-in-harness"]),
      ),
      { word: "Edits in your clone", step: null },
    ],
    [
      "retry on a target holding Local edits beside Edits in your clone",
      retryNotice(
        refusal("deployed-diverged-from-lock"),
        { kind: "deploy", release: "v1.0.0" },
        editedCopyMark(["edits-in-harness", "local-edits"]),
      ),
      { word: "Local edits", step: null },
    ],
  ];

  it.each(NOTICES)("%s", (_, notice, expected) => {
    expect(read(notice)).toEqual(expected);
  });
});
