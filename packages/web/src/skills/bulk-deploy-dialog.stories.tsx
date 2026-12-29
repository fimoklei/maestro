import type { Meta, StoryObj } from "@storybook/react-vite";
import {
  deployAttentionNotice,
  deployNoticeFor,
} from "../deploy-state/notice-copy";
import { SKILL_MARKS } from "../deploy-state/skill-mark";
import { BulkDeployDialog } from "./bulk-deploy-dialog";
import { bulkDeployDescription } from "./skills-copy";

const meta = {
  title: "Skills/BulkDeployDialog",
  component: BulkDeployDialog,
  args: {
    count: 6,
    targets: [
      { value: "global", label: "Global" },
      { value: "/Users/m/Projects/maestro", label: "maestro" },
    ],
    selected: null,
    skills: [
      {
        tone: "neutral",
        legend: "Skills · 3",
        rows: [
          { key: "grilling", name: "grilling" },
          { key: "prototype", name: "prototype" },
          { key: "wayfinder", name: "wayfinder" },
        ],
      },
    ],
    writesTo: null,
    description: null,
    onSelect: () => {},
    unavailable: null,
    fieldsChanged: false,
    busy: false,
    failure: null,
    report: null,
    reportFailure: null,
    onDeploy: () => {},
    onClose: () => {},
  },
} satisfies Meta<typeof BulkDeployDialog>;

export default meta;

type Story = StoryObj<typeof meta>;

export const PickTarget: Story = {
  args: { unavailable: "Choose a target." },
};

export const TargetChosen: Story = {
  args: {
    selected: "/Users/m/Projects/maestro",
    description: bulkDeployDescription(2, "maestro"),
    skills: [
      {
        tone: "neutral",
        legend: "To deploy · 2",
        rows: [
          { key: "grilling", name: "grilling" },
          { key: "prototype", name: "prototype" },
        ],
      },
      {
        tone: "neutral",
        legend: "Already up to date · 1",
        rows: [{ key: "wayfinder", name: "wayfinder" }],
      },
    ],
  },
};

// A one-tool machine: the undetected tool's folder shows muted.
export const GlobalChosen: Story = {
  args: {
    selected: "global",
    description: bulkDeployDescription(3, "Global"),
    writesTo: {
      tone: "neutral",
      legend: "Writes to",
      rows: [
        { key: "claude", name: "~/.claude/skills", machineName: true },
        {
          key: "agents",
          name: "~/.agents/skills",
          machineName: true,
          muted: true,
          sentence: "Codex not detected · not written",
        },
      ],
    },
  },
};

export const LoadingTargets: Story = {
  args: { unavailable: "Loading targets…" },
};

export const Deploying: Story = { args: { busy: true } };

export const DidNotRun: Story = {
  args: {
    failure: {
      level: "error",
      label: "Deploy to maestro didn't run",
      message:
        "The Maestro server didn't respond. Deploy to this target again.",
    },
  },
};

const NO_GITHUB_ACCESS = {
  tone: "failed" as const,
  ...deployNoticeFor(
    { error: "auth-required", names: ["research", "code-review"] },
    null,
  ),
};

const FOLDER_IN_THE_WAY = {
  tone: "failed" as const,
  ...deployNoticeFor(
    {
      error: "hand-made-skill-folder",
      names: ["research", "code-review"],
      handMade: ["/Users/m/Projects/maestro/.claude/skills/wayfinder"],
    },
    null,
  ),
};

const failedReport = (
  heading: string,
  rows: { name: string; problem: typeof NO_GITHUB_ACCESS }[],
) => ({
  heading,
  writtenTo: null,
  notice: null,
  stoppedHalfway: false,
  action: null,
  groups: [
    { tone: "failed" as const, label: "Failed", landed: false, rows },
    {
      tone: "neutral" as const,
      label: "Already up to date",
      landed: false,
      rows: [{ name: "wayfinder" }],
    },
  ],
});

export const OneCauseStoppedEverySkill: Story = {
  args: {
    count: 3,
    report: failedReport("Deployed 0 of 2 skills to maestro", [
      { name: "research", problem: FOLDER_IN_THE_WAY },
      { name: "code-review", problem: FOLDER_IN_THE_WAY },
    ]),
  },
};

export const TwoCausesAndNothingDeployed: Story = {
  args: {
    count: 3,
    report: failedReport("Deployed 0 of 2 skills to maestro", [
      { name: "research", problem: NO_GITHUB_ACCESS },
      { name: "code-review", problem: FOLDER_IN_THE_WAY },
    ]),
  },
};

export const PartialReport: Story = {
  args: {
    report: {
      heading:
        "Deployed to maestro · 2 failed · 1 attention · 2 deployed · 1 skipped",
      writtenTo: null,
      notice: null,
      stoppedHalfway: false,
      action: null,
      groups: [
        {
          tone: "good",
          label: "Deployed",
          landed: true,
          rows: [
            { name: "grilling", detail: "v1.4.0" },
            { name: "prototype", detail: "v1.4.0" },
          ],
        },
        {
          tone: "neutral",
          label: "Already up to date",
          landed: false,
          rows: [{ name: "wayfinder" }],
        },
        {
          tone: "attention",
          label: "Attention",
          landed: false,
          rows: [
            {
              name: "tdd",
              problem: {
                tone: "attention",
                label: "Local edits",
                message:
                  "Deploy this skill again to replace the local edits with the latest release.",
              },
              action: { label: "Deploy tdd again", onClick: () => {} },
            },
          ],
        },
        {
          tone: "failed",
          label: "Failed",
          landed: false,
          rows: [
            { name: "research", problem: NO_GITHUB_ACCESS },
            { name: "code-review", problem: NO_GITHUB_ACCESS },
          ],
        },
      ],
    },
  },
};

export const AttentionEditsInTheHarness: Story = {
  args: {
    count: 1,
    report: {
      heading: "Deployed 0 of 1 skill to maestro",
      writtenTo: null,
      notice: null,
      stoppedHalfway: false,
      action: null,
      groups: [
        {
          tone: "attention",
          label: "Attention",
          landed: false,
          rows: [
            {
              name: "tdd",
              problem: {
                tone: "attention",
                ...deployAttentionNotice(
                  {
                    name: "tdd",
                    error: "deployed-diverged-from-lock",
                    forceable: true,
                    copyReceipt: "c".repeat(64),
                  },
                  SKILL_MARKS["edits-in-harness"],
                ),
              },
              action: { label: "Deploy tdd again", onClick: () => {} },
            },
          ],
        },
      ],
    },
  },
};

export const GlobalReport: Story = {
  args: {
    count: 2,
    report: {
      heading: "Deployed 2 of 2 skills to Global",
      writtenTo: [
        {
          key: "claude",
          name: "~/.claude/skills",
          tone: "good",
          fact: "2 skills deployed",
          details: [],
          step: null,
        },
        {
          key: "codex",
          name: "~/.agents/skills",
          tone: "neutral",
          muted: true,
          fact: "Codex not detected · not written",
          details: [],
          step: null,
        },
      ],
      notice: null,
      stoppedHalfway: false,
      action: null,
      groups: [
        {
          tone: "good",
          label: "Deployed",
          landed: true,
          rows: [
            { name: "code-review", detail: "v2.0.0" },
            { name: "commit-message", detail: "v2.0.0" },
          ],
        },
      ],
    },
  },
};

export const GlobalReportFolderShort: Story = {
  args: {
    count: 2,
    report: {
      heading: "Deployed 1 of 2 skills to Global",
      writtenTo: [
        {
          key: "claude",
          name: "~/.claude/skills",
          tone: "good",
          fact: "2 skills deployed",
          details: [],
          step: null,
        },
        {
          key: "codex",
          name: "~/.agents/skills",
          tone: "failed",
          fact: "1 of 2 skills missing",
          details: [{ label: "Missing", value: "commit-message" }],
          step: "Retry the deploy to run it again.",
        },
      ],
      notice: null,
      stoppedHalfway: true,
      action: { label: "Retry deploy", onRun: () => {} },
      groups: [
        {
          tone: "good",
          label: "Deployed",
          landed: true,
          rows: [{ name: "code-review", detail: "v2.0.0" }],
        },
      ],
    },
  },
};

export const GlobalReportHeldByLocalEdits: Story = {
  args: {
    count: 2,
    report: {
      heading: "Deployed 0 of 2 skills to Global",
      notice: {
        level: "warning",
        label: "Local edits",
        message:
          "Nothing was deployed, because commit-message has local edits.",
        items: [
          "Select Deploy again to replace those edits with the latest release and deploy these 2 skills.",
        ],
        detail:
          "Global skills deploy together, so local edits to commit-message also prevented code-review from being deployed.",
      },
      writtenTo: [
        {
          key: "claude",
          name: "~/.claude/skills",
          tone: "neutral",
          fact: "0 of 2 skills deployed",
          details: [],
          step: null,
        },
        {
          key: "codex",
          name: "~/.agents/skills",
          tone: "neutral",
          fact: "0 of 2 skills deployed",
          details: [],
          step: null,
        },
      ],
      stoppedHalfway: false,
      action: { label: "Deploy again", onRun: () => {} },
      groups: [
        {
          tone: "attention",
          label: "Attention",
          landed: false,
          rows: [{ name: "code-review" }, { name: "commit-message" }],
        },
      ],
    },
  },
};

export const LongList: Story = {
  args: {
    selected: "/Users/m/Projects/maestro",
    description: bulkDeployDescription(12, "maestro"),
    skills: [
      {
        tone: "neutral",
        legend: "To deploy · 12",
        rows: Array.from({ length: 12 }, (_, index) => ({
          key: `skill-${index}`,
          name: `a-skill-with-a-long-name-${index + 1}`,
        })),
      },
      {
        tone: "neutral",
        legend: "Already up to date · 1",
        rows: [{ key: "wayfinder", name: "wayfinder" }],
      },
    ],
  },
};
