import type { UpdatePreview } from "@maestro/core";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { HttpError } from "../api/http";
import { retryNotice } from "./notice-copy";
import { SKILL_MARKS } from "./skill-mark";
import {
  globalUpdateNotice,
  knownUpdateCause,
  updateCause,
  updatePreviewNotice,
} from "./update-notice-copy";
import { UpdateTargetDialog } from "./update-target-dialog";

const row = (name: string) => ({
  name,
  url: `https://github.com/acme/harness/tree/v0.3.4/.apm/skills/${name}`,
});

const PREVIEW: UpdatePreview = {
  release: "v0.3.2",
  chosenRelease: "v0.3.4",
  counts: { changed: 2, removed: 1, unchanged: 3 },
  addedByThisDeploy: [],
  changed: [row("tdd"), row("jobs")],
  removed: ["review"],
  unchanged: ["grill", "brief", "worktree"],
  newInRelease: [row("wizard")],
  localEdits: { discard: [], unverified: [] },
  selection: {
    current: ["tdd", "jobs", "review", "grill", "brief", "worktree"],
    desired: ["tdd", "jobs", "grill", "brief", "worktree"],
  },
  copyReceipt: null,
  token: "a".repeat(64),
};

const meta = {
  title: "DeployState/UpdateTargetDialog",
  component: UpdateTargetDialog,
  args: {
    targetName: "harness",
    folders: null,
    preview: PREVIEW,
    isLoading: false,
    error: null,
    blocked: false,
    onCancel: () => {},
    onConfirm: () => {},
  },
} satisfies Meta<typeof UpdateTargetDialog>;
export default meta;

type Story = StoryObj<typeof meta>;

export const Priced: Story = {};

export const NoContentChanges: Story = {
  args: {
    preview: {
      ...PREVIEW,
      counts: { changed: 0, removed: 0, unchanged: 3 },
      changed: [],
      removed: [],
      selection: {
        current: ["grill", "brief", "worktree"],
        desired: ["grill", "brief", "worktree"],
      },
    },
  },
};

const GLOBAL_FOLDERS = [
  { path: "~/.claude/skills", tool: "claude", detected: true },
  { path: "~/.agents/skills", tool: "codex", detected: true },
] as const;

export const Global: Story = {
  args: { targetName: "Global", folders: GLOBAL_FOLDERS },
};

export const GlobalCodexNotDetected: Story = {
  args: {
    targetName: "Global",
    folders: [GLOBAL_FOLDERS[0], { ...GLOBAL_FOLDERS[1], detected: false }],
  },
};

export const ConsentRequired: Story = {
  args: {
    targetName: "Global",
    folders: GLOBAL_FOLDERS,
    preview: {
      ...PREVIEW,
      localEdits: {
        discard: [{ name: "tdd", tool: "claude" }],
        unverified: [{ name: "jobs", tool: "codex" }],
      },
      copyReceipt: "b".repeat(64),
    },
  },
};

const LONG_NAME =
  "generate-integration-tests-for-the-payments-service-webhook-flow";

export const LongSkillName: Story = {
  args: {
    targetName: "Global",
    folders: GLOBAL_FOLDERS,
    preview: {
      ...PREVIEW,
      changed: [row(LONG_NAME), row("jobs")],
      localEdits: {
        discard: [{ name: LONG_NAME, tool: "claude" }],
        unverified: [],
      },
      selection: {
        ...PREVIEW.selection,
        current: [LONG_NAME, ...PREVIEW.selection.current.slice(1)],
        desired: [LONG_NAME, ...PREVIEW.selection.desired.slice(1)],
      },
      copyReceipt: "b".repeat(64),
    },
  },
};

export const RetryRefusedOverEditsInTheHarness: Story = {
  args: {
    error: retryNotice(
      new HttpError(409, "unused", "deployed-diverged-from-lock"),
      { kind: "update", release: "v0.3.4" },
      SKILL_MARKS["edits-in-harness"],
    ),
  },
};

export const BecomesEmpty: Story = {
  args: {
    preview: {
      ...PREVIEW,
      counts: { changed: 0, removed: 1, unchanged: 0 },
      changed: [],
      unchanged: [],
      removed: ["review"],
      selection: { current: ["review"], desired: [] },
    },
  },
};

export const AddedByThisDeploy: Story = {
  args: {
    preview: {
      ...PREVIEW,
      addedByThisDeploy: [row("wizard")],
      newInRelease: [],
      selection: {
        ...PREVIEW.selection,
        desired: [...PREVIEW.selection.desired, "wizard"],
      },
    },
  },
};

export const Refused: Story = {
  args: {
    preview: null,
    error: updatePreviewNotice(new HttpError(404, "unused", "not-deployed")),
  },
};

export const Outcome: Story = {
  args: {
    outcome: {
      kind: "skills",
      cause: null,
      rows: [
        { name: "tdd", tool: null, state: "written" },
        { name: "jobs", tool: null, state: "written" },
        { name: "review", tool: null, state: "removed" },
      ],
    },
  },
};

export const IncompleteOutcome: Story = {
  args: {
    incomplete: true,
    outcome: {
      kind: "skills",
      cause: null,
      rows: [
        { name: "tdd", tool: null, state: "written" },
        { name: "jobs", tool: "claude", state: "written" },
        { name: "jobs", tool: "codex", state: "not-updated" },
        { name: "review", tool: null, state: "not-removed" },
      ],
    },
  },
};

export const OneCauseStoppedEverySkill: Story = {
  args: {
    incomplete: true,
    preview: {
      ...PREVIEW,
      counts: { changed: 2, removed: 0, unchanged: 3 },
      removed: [],
    },
    outcome: {
      kind: "skills",
      cause: null,
      rows: ["tdd", "jobs"].map((name) => ({
        name,
        tool: null,
        state: "not-updated" as const,
      })),
    },
  },
};

const linkedFolder = knownUpdateCause(
  new HttpError(409, "unused", "destination-symlinked", {
    linked: { kind: "skill-folder", path: "~/.claude/skills/tdd" },
  }),
);

export const LinkedFolderStoppedTheUpdate: Story = {
  args: {
    ...OneCauseStoppedEverySkill.args,
    outcome: {
      kind: "skills",
      cause: linkedFolder,
      rows: ["tdd", "jobs"].map((name) => ({
        name,
        tool: null,
        state: "not-updated" as const,
      })),
    },
  },
};

const receiptRefused = new HttpError(
  409,
  "unused",
  "deployment-receipt-refused",
  {
    deploymentReceipt:
      "e33a33536db291b4f076dc189509b56eb333b8477eda4d797d11f3d9a473806d.json",
  },
);

export const DeploymentReceiptStoppedTheUpdate: Story = {
  args: {
    ...OneCauseStoppedEverySkill.args,
    outcome: {
      kind: "skills",
      cause: knownUpdateCause(receiptRefused),
      rows: ["tdd", "jobs"].map((name) => ({
        name,
        tool: null,
        state: "not-updated" as const,
      })),
    },
  },
};

export const RetryMetTheDeploymentReceipt: Story = {
  args: {
    ...DeploymentReceiptStoppedTheUpdate.args,
    outcome: {
      kind: "skills",
      cause: "in-failure",
      rows: ["tdd", "jobs"].map((name) => ({
        name,
        tool: null,
        state: "not-updated" as const,
      })),
    },
    error: retryNotice(
      receiptRefused,
      { kind: "update", release: "v0.3.4" },
      null,
    ),
  },
};

export const TimedOutBeforeTheCopiesMoved: Story = {
  args: {
    ...OneCauseStoppedEverySkill.args,
    outcome: {
      kind: "skills",
      cause: updateCause(new HttpError(504, "unused", "update-timed-out")),
      rows: [
        { name: "tdd", tool: null, state: "not-updated" },
        { name: "jobs", tool: null, state: "not-updated" },
        { name: "review", tool: null, state: "removed" },
      ],
    },
  },
};

export const FailedWithEveryCopyAtTheRelease: Story = {
  args: {
    incomplete: true,
    outcome: {
      kind: "skills",
      cause: updateCause(new HttpError(502, "unused", "update-failed")),
      rows: [
        { name: "tdd", tool: null, state: "written" },
        { name: "jobs", tool: null, state: "written" },
        { name: "review", tool: null, state: "removed" },
      ],
    },
  },
};

export const LinkedFolderBesideARemoval: Story = {
  args: {
    incomplete: true,
    outcome: {
      kind: "skills",
      cause: linkedFolder,
      rows: [
        { name: "tdd", tool: null, state: "not-updated" },
        { name: "jobs", tool: null, state: "not-updated" },
        { name: "review", tool: null, state: "removed" },
      ],
    },
  },
};

export const RetryMetTheFolder: Story = {
  args: {
    ...LinkedFolderBesideARemoval.args,
    outcome: {
      kind: "skills",
      cause: "in-failure",
      rows: [
        { name: "tdd", tool: null, state: "not-updated" },
        { name: "jobs", tool: null, state: "not-updated" },
        { name: "review", tool: null, state: "removed" },
      ],
    },
    error: retryNotice(
      new HttpError(409, "unused", "destination-symlinked", {
        linked: { kind: "skill-folder", path: "~/.claude/skills/tdd" },
      }),
      { kind: "update", release: "v0.3.4" },
      null,
    ),
  },
};

export const OutcomeNotConfirmed: Story = {
  args: {
    outcome: {
      kind: "skills",
      cause: null,
      rows: [
        { name: "tdd", tool: null, state: "written" },
        { name: "jobs", tool: null, state: "not-confirmed" },
        { name: "review", tool: null, state: "removed" },
      ],
    },
  },
};

export const RetryFailed: Story = {
  args: {
    ...IncompleteOutcome.args,
    error: retryNotice(
      new HttpError(502, "unused", "retry-timed-out"),
      { kind: "update", release: "v0.3.4" },
      null,
    ),
  },
};

const SELECTED = ["tdd", "jobs", "grill", "brief", "worktree"];
const written = (names: readonly string[]) =>
  names.map((name) => ({ name, state: "written" as const }));

export const GlobalUpdated: Story = {
  args: {
    targetName: "Global",
    folders: GLOBAL_FOLDERS,
    outcome: {
      kind: "folders",
      cause: null,
      report: {
        release: "v0.3.4",
        places: [
          {
            path: "~/.claude/skills",
            tool: "claude",
            detected: true,
            skills: written(SELECTED),
          },
          {
            path: "~/.agents/skills",
            tool: "codex",
            detected: false,
            skills: [],
          },
        ],
      },
    },
  },
};

export const GlobalOneFolderBehind: Story = {
  args: {
    targetName: "Global",
    folders: GLOBAL_FOLDERS,
    incomplete: true,
    outcome: {
      kind: "folders",
      cause: null,
      report: {
        release: "v0.3.4",
        places: [
          {
            path: "~/.claude/skills",
            tool: "claude",
            detected: true,
            skills: written(SELECTED),
          },
          {
            path: "~/.agents/skills",
            tool: "codex",
            detected: true,
            skills: [
              { name: "tdd", state: "not-updated", stillAt: "v0.3.2" },
              { name: "jobs", state: "not-updated", stillAt: null },
              { name: "grill", state: "missing" },
              ...written(["brief", "worktree"]),
            ],
          },
        ],
      },
    },
  },
};

export const GlobalIncompleteAtTheRelease: Story = {
  args: {
    targetName: "Global",
    folders: GLOBAL_FOLDERS,
    incomplete: true,
    outcome: {
      kind: "folders",
      cause: null,
      report: {
        release: "v0.3.4",
        places: GLOBAL_FOLDERS.map((folder) => ({
          ...folder,
          skills: written(SELECTED),
        })),
      },
    },
  },
};

export const GlobalOneCauseStoppedEverySkill: Story = {
  args: {
    ...OneCauseStoppedEverySkill.args,
    targetName: "Global",
    folders: GLOBAL_FOLDERS,
    outcome: {
      kind: "folders",
      cause: null,
      report: {
        release: "v0.3.4",
        places: GLOBAL_FOLDERS.map((folder) => ({
          ...folder,
          skills: [
            ...["tdd", "jobs"].map((name) => ({
              name,
              state: "not-updated" as const,
              stillAt: "v0.3.2",
            })),
            ...written(["grill", "brief", "worktree"]),
          ],
        })),
      },
    },
  },
};

export const GlobalOutcomeUnknown: Story = {
  args: {
    targetName: "Global",
    folders: GLOBAL_FOLDERS,
    outcome: { kind: "unknown" },
    error: globalUpdateNotice(new HttpError(502, "unused", "update-failed"))
      .notice,
  },
};
