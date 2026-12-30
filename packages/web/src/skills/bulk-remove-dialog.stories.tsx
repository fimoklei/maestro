import type { DeployTarget } from "@maestro/core";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { HttpError } from "../api/http";
import { removeNotice } from "../deploy-state/removal-notice-copy";
import type { RemovePreflightView } from "../deploy-state/remove-preflight-view";
import { SKILL_MARKS } from "../deploy-state/skill-mark";
import { BulkRemoveDialog } from "./bulk-remove-dialog";
import {
  type BulkRemoveCheckedTarget,
  bulkRemoveDialogView,
} from "./bulk-remove-dialog-view";
import {
  type BulkRemoveRunTarget,
  bulkRemoveReportView,
} from "./bulk-remove-report-view";

const GLOBAL: DeployTarget = { kind: "global" };
const repo = (repoPath: string): DeployTarget => ({ kind: "repo", repoPath });

const clean: RemovePreflightView = {
  kind: "offered",
  check: { kind: "repo", warning: "none" },
};
const refused = (
  code: Extract<RemovePreflightView, { kind: "refused" }>["code"],
  body?: unknown,
): RemovePreflightView => ({
  kind: "refused",
  code,
  notice: removeNotice(new HttpError(409, "unused", code, body), null),
});

const checked = (
  label: string,
  preflight: RemovePreflightView,
  mark: BulkRemoveCheckedTarget["mark"] = SKILL_MARKS["up-to-date"],
): BulkRemoveCheckedTarget => ({ label, version: "v1.2.0", mark, preflight });

const cleanTargets = (count: number): BulkRemoveCheckedTarget[] =>
  ["Global", "/dev/acme-web", "/dev/acme-api", "/dev/legacy-etl"]
    .slice(0, count)
    .map((label) => checked(label, clean));

const candidate = (
  target: DeployTarget,
  label: string,
  mark: BulkRemoveRunTarget["mark"] = SKILL_MARKS["up-to-date"],
): BulkRemoveRunTarget => ({
  target,
  label,
  version: "v1.2.0",
  mark,
  refusal: null,
});

const removedRow = (target: DeployTarget) => ({ target, version: "v1.2.0" });

const meta = {
  title: "Skills/BulkRemoveDialog",
  component: BulkRemoveDialog,
  args: {
    skillName: "tdd",
    targetCount: 4,
    view: bulkRemoveDialogView(cleanTargets(4)),
    isRemoving: false,
    report: null,
    onCancel: () => {},
    onConfirm: () => {},
  },
} satisfies Meta<typeof BulkRemoveDialog>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Checking: Story = {
  args: {
    view: bulkRemoveDialogView([
      ...cleanTargets(1),
      ...["/dev/acme-web", "/dev/acme-api", "/dev/legacy-etl"].map((label) =>
        checked(label, {
          kind: "offered",
          check: { kind: "unanswered", warning: "checking" },
        }),
      ),
    ]),
  },
};

export const AllClean: Story = {};

export const LosesWork: Story = {
  args: {
    targetCount: 5,
    view: bulkRemoveDialogView([
      ...cleanTargets(2),
      checked("/dev/acme-api", {
        kind: "offered",
        check: { kind: "repo", warning: "cannot-verify" },
      }),
      checked("/dev/design-tokens", {
        kind: "offered",
        check: { kind: "unanswered", warning: "check-failed" },
      }),
      checked("/dev/docs-site", {
        ...clean,
        keptUnverified: [
          { name: "commit-message", folders: [] },
          { name: "test-plan", folders: [] },
        ],
      }),
    ]),
  },
};

export const CannotBeRemoved: Story = {
  args: {
    targetCount: 7,
    view: bulkRemoveDialogView([
      ...cleanTargets(3),
      checked("/dev/legacy-etl", refused("repo-not-registered")),
      checked(
        "/dev/acme-docs",
        refused("deployed-diverged-from-lock"),
        SKILL_MARKS["local-edits"],
      ),
      checked(
        "/dev/design-tokens",
        refused("deployed-diverged-from-lock"),
        SKILL_MARKS["local-edits"],
      ),
      checked(
        "/dev/docs-site",
        refused("deployed-diverged-pinned-per-skill"),
        SKILL_MARKS["local-edits"],
      ),
    ]),
  },
};

export const CannotBeRemovedLongPath: Story = {
  args: {
    targetCount: 2,
    view: bulkRemoveDialogView([
      checked(
        "Global",
        refused("deployed-diverged-from-lock", {
          former: ["~/work/clients/acme/platform/.claude-configuration/skills"],
        }),
        SKILL_MARKS["local-edits"],
      ),
      ...cleanTargets(2).slice(1),
    ]),
  },
};

export const OtherSkillsEdited: Story = {
  args: {
    targetCount: 2,
    view: bulkRemoveDialogView([
      checked("Global", refused("kept-diverged-from-lock")),
      checked("/dev/acme-web", refused("kept-diverged-from-lock")),
    ]),
  },
};

export const Running: Story = {
  args: { isRemoving: true },
};

export const OutcomeUnknown: Story = {
  args: {
    report: bulkRemoveReportView({
      targets: [],
      error: new TypeError("Failed to fetch"),
    }),
  },
};

export const ReportClean: Story = {
  args: {
    report: bulkRemoveReportView({
      targets: [
        candidate(GLOBAL, "Global"),
        candidate(repo("/dev/acme-web"), "/dev/acme-web"),
        candidate(repo("/dev/acme-api"), "/dev/acme-api"),
        candidate(repo("/dev/legacy-etl"), "/dev/legacy-etl"),
      ],
      report: {
        name: "tdd",
        removed: [
          GLOBAL,
          repo("/dev/acme-web"),
          repo("/dev/acme-api"),
          repo("/dev/legacy-etl"),
        ].map(removedRow),
        refused: [],
        failed: [],
      },
    }),
  },
};

export const ReportPartial: Story = {
  args: {
    targetCount: 6,
    report: bulkRemoveReportView({
      targets: [
        candidate(GLOBAL, "Global"),
        candidate(repo("/dev/acme-web"), "/dev/acme-web"),
        candidate(repo("/dev/docs-site"), "/dev/docs-site"),
        candidate(repo("/dev/acme-api"), "/dev/acme-api"),
        candidate(
          repo("/dev/legacy-etl"),
          "/dev/legacy-etl",
          SKILL_MARKS["local-edits"],
        ),
        candidate(
          repo("/dev/design-tokens"),
          "/dev/design-tokens",
          SKILL_MARKS["local-edits"],
        ),
      ],
      report: {
        name: "tdd",
        removed: [
          removedRow(repo("/dev/acme-web")),
          removedRow(repo("/dev/docs-site")),
        ],
        refused: [
          {
            target: repo("/dev/legacy-etl"),
            reason: "deployed-diverged-from-lock",
          },
          {
            target: repo("/dev/design-tokens"),
            reason: "deployed-diverged-from-lock",
          },
          { target: GLOBAL, reason: "kept-diverged-from-lock" },
        ],
        failed: [
          {
            target: repo("/dev/acme-api"),
            reason: "remove-in-progress",
            report: {
              release: "v1.2.0",
              places: [
                {
                  tool: "claude",
                  path: "/dev/acme-api/.claude/skills",
                  detected: true,
                  skills: [{ name: "tdd", state: "not-removed" }],
                },
              ],
            },
          },
        ],
      },
    }),
  },
};

const STOPPED = [repo("/dev/acme-web"), repo("/dev/acme-api")];

export const ReportOneCauseStoppedEveryTarget: Story = {
  args: {
    targetCount: 2,
    report: bulkRemoveReportView({
      targets: [
        candidate(repo("/dev/acme-web"), "/dev/acme-web"),
        candidate(repo("/dev/acme-api"), "/dev/acme-api"),
      ],
      report: {
        name: "tdd",
        removed: [],
        refused: [],
        failed: STOPPED.map((target) => ({
          target,
          reason: "manifest-not-recognised" as const,
        })),
      },
    }),
  },
};

export const ReportNeverStarted: Story = {
  args: {
    report: bulkRemoveReportView({
      targets: [],
      error: new HttpError(409, "refused", "invalid-body"),
    }),
  },
};
