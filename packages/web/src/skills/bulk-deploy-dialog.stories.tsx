import type { ReportSkill } from "@maestro/core";
import type { Meta, StoryObj } from "@storybook/react-vite";
import {
  deployAttentionNotice,
  deployNoticeFor,
} from "../deploy-state/notice-copy";
import { SKILL_MARKS } from "../deploy-state/skill-mark";
import {
  type FolderReport,
  folderRows,
  heldLine,
  writtenToLine,
} from "../deploy-state/written-to-copy";
import { BulkDeployDialog } from "./bulk-deploy-dialog";
import { heldDeployNotice } from "./held-deploy-copy";
import {
  bulkDeployDescription,
  bulkDeployDescriptionWithDuplicates,
  DEPLOYED_ELSEWHERE,
  deployedElsewhereLegend,
  leftOutNote,
  NO_SKILL_TO_DEPLOY,
  scopeNotCheckedNotice,
} from "./skills-copy";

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

const DUPLICATES = {
  tone: "attention" as const,
  legend: deployedElsewhereLegend(2),
  rows: [
    { key: "wayfinder", name: "wayfinder", sentence: "Deployed to maestro" },
    {
      key: "long",
      name: "writing-release-notes-for-enterprise-customers",
      sentence:
        "Deployed to …/customer-success-platform/onboarding-workflows, maestro and web-app",
    },
  ],
};

export const DuplicatesLeftOut: Story = {
  args: {
    count: 3,
    selected: "global",
    description: bulkDeployDescriptionWithDuplicates({
      count: 1,
      target: "Global",
    }),
    skills: [
      {
        tone: "neutral",
        boxes: "none",
        legend: "To deploy · 1",
        rows: [{ key: "grilling", name: "grilling" }],
      },
      DUPLICATES,
    ],
    duplicates: { deployCount: 1, checked: new Set(), onToggle: () => {} },
  },
};

export const EveryDuplicateLeftOut: Story = {
  args: {
    ...DuplicatesLeftOut.args,
    count: 2,
    unavailable: NO_SKILL_TO_DEPLOY,
    description: bulkDeployDescriptionWithDuplicates({
      count: 0,
      target: "Global",
    }),
    skills: [DUPLICATES],
    duplicates: { deployCount: 0, checked: new Set(), onToggle: () => {} },
  },
};

export const DuplicateKept: Story = {
  args: {
    ...DuplicatesLeftOut.args,
    description: bulkDeployDescriptionWithDuplicates({
      count: 2,
      target: "Global",
    }),
    duplicates: {
      deployCount: 2,
      checked: new Set(["wayfinder"]),
      onToggle: () => {},
    },
  },
};

export const ScopeNotChecked: Story = {
  args: {
    ...TargetChosen.args,
    selected: "global",
    description: bulkDeployDescription(2, "Global"),
    unchecked: {
      level: "warning",
      ...scopeNotCheckedNotice(
        ["maestro", "…/customer-success-platform/onboarding-workflows"],
        3,
      ),
    },
  },
};

export const ReportWithDuplicatesLeftOut: Story = {
  args: {
    count: 3,
    selected: "/Users/m/Projects/maestro",
    report: {
      heading: "Deployed 1 of 1 skill to maestro",
      writtenTo: null,
      notice: null,
      stoppedHalfway: false,
      action: null,
      groups: [
        {
          tone: "neutral",
          label: DEPLOYED_ELSEWHERE,
          landed: false,
          rows: [{ name: "wayfinder" }, { name: "prototype" }],
          note: leftOutNote(2),
        },
        {
          tone: "good",
          label: "Deployed",
          landed: true,
          rows: [{ name: "grilling", version: "v1.2.0" }],
        },
      ],
    },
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
    {
      tone: "failed" as const,
      label: "Failed",
      landed: false as const,
      rows,
    },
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
            { name: "grilling", version: "v1.4.0" },
            { name: "prototype", version: "v1.4.0" },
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
                  "Select Overwrite and deploy to replace the local edits with the latest release.",
              },
              action: {
                label: "Overwrite and deploy",
                accessibleName: "Overwrite and deploy tdd",
                onClick: () => {},
              },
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
              action: {
                label: "Overwrite and deploy",
                accessibleName: "Overwrite and deploy tdd",
                onClick: () => {},
              },
            },
          ],
        },
      ],
    },
  },
};

const WRITTEN: ReportSkill[] = [
  { name: "code-review", state: "written" },
  { name: "commit-message", state: "written" },
];

const CLAUDE_FOLDER: FolderReport = {
  path: "~/.claude/skills",
  tool: "claude",
  detected: true,
  skills: WRITTEN,
};

const CODEX_FOLDER: FolderReport = {
  path: "~/.agents/skills",
  tool: "codex",
  detected: true,
  skills: WRITTEN,
};

const deployedLine = (folder: FolderReport) =>
  writtenToLine(folder, { statedElsewhere: new Set(), retry: true });

export const GlobalReport: Story = {
  args: {
    count: 2,
    report: {
      heading: "Deployed 2 of 2 skills to Global",
      writtenTo: folderRows(
        [CLAUDE_FOLDER, { ...CODEX_FOLDER, detected: false }],
        deployedLine,
      ),
      notice: null,
      stoppedHalfway: false,
      action: null,
      groups: [
        {
          tone: "good",
          label: "Deployed",
          landed: true,
          rows: [
            { name: "code-review", version: "v2.0.0" },
            { name: "commit-message", version: "v2.0.0" },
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
      writtenTo: folderRows(
        [
          CLAUDE_FOLDER,
          {
            ...CODEX_FOLDER,
            skills: [
              { name: "code-review", state: "written" },
              { name: "commit-message", state: "missing" },
            ],
          },
        ],
        deployedLine,
      ),
      notice: null,
      stoppedHalfway: true,
      action: { label: "Retry deploy", onRun: () => {} },
      groups: [
        {
          tone: "good",
          label: "Deployed",
          landed: true,
          rows: [{ name: "code-review", version: "v2.0.0" }],
        },
      ],
    },
  },
};

export const GlobalReportRefusedBesideFolderShort: Story = {
  args: {
    count: 2,
    report: {
      heading: "Deployed 0 of 2 skills to Global",
      writtenTo: folderRows(
        [
          {
            ...CLAUDE_FOLDER,
            skills: [
              {
                name: "research",
                state: "refused",
                reason: "hand-made-skill-folder",
              },
              { name: "commit-message", state: "written" },
            ],
          },
          {
            ...CODEX_FOLDER,
            skills: [
              {
                name: "research",
                state: "refused",
                reason: "hand-made-skill-folder",
              },
              { name: "commit-message", state: "missing" },
            ],
          },
        ],
        deployedLine,
      ),
      notice: null,
      stoppedHalfway: true,
      action: { label: "Retry deploy", onRun: () => {} },
      groups: [
        {
          tone: "failed",
          label: "Failed",
          landed: false,
          rows: [{ name: "research", problem: FOLDER_IN_THE_WAY }],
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
          "Select Overwrite and deploy to replace those edits with the latest release and deploy these 2 skills.",
        ],
        detail:
          "Global skills deploy together, so local edits to commit-message also prevented code-review from being deployed.",
      },
      writtenTo: folderRows([CLAUDE_FOLDER, CODEX_FOLDER], () =>
        heldLine(2, 0),
      ),
      stoppedHalfway: false,
      action: { label: "Overwrite and deploy", onRun: () => {} },
      groups: [
        {
          tone: "attention",
          label: "Attention",
          landed: false,
          rows: [
            { name: "code-review", problem: "in-bar" },
            { name: "commit-message", problem: "in-bar" },
          ],
        },
      ],
    },
  },
};

export const GlobalReportHeldBesideATimeout: Story = {
  args: {
    ...GlobalReportHeldByLocalEdits.args,
    report: {
      heading: "Deployed 0 of 2 skills to Global",
      notice: {
        level: "warning",
        ...heldDeployNotice({
          edited: ["commit-message"],
          held: ["commit-message"],
          nothingDeployed: false,
        }),
      },
      writtenTo: folderRows([CLAUDE_FOLDER, CODEX_FOLDER], () =>
        heldLine(1, 1),
      ),
      stoppedHalfway: false,
      action: { label: "Overwrite and deploy", onRun: () => {} },
      groups: [
        {
          tone: "failed",
          label: "Failed",
          landed: false,
          rows: [
            {
              name: "code-review",
              problem: {
                tone: "failed",
                ...deployNoticeFor(
                  {
                    names: ["code-review"],
                    error: "deploy-timed-out",
                  },
                  null,
                ),
              },
            },
          ],
        },
        {
          tone: "attention",
          label: "Attention",
          landed: false,
          rows: [{ name: "commit-message", problem: "in-bar" }],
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
