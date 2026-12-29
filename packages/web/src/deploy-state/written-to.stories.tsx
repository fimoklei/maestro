import type { ReportSkill } from "@maestro/core";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { WrittenTo } from "./written-to";
import {
  type FolderReport,
  folderRows,
  unconfirmedLine,
  writtenToLine,
} from "./written-to-copy";

const claude = (skills: ReportSkill[]): FolderReport => ({
  path: "~/.claude/skills",
  tool: "claude",
  detected: true,
  skills,
});

const codex = (skills: ReportSkill[], detected = true): FolderReport => ({
  path: "~/.agents/skills",
  tool: "codex",
  detected,
  skills,
});

const rows = (folders: FolderReport[]) =>
  folderRows(folders, (folder) =>
    writtenToLine(folder, { statedElsewhere: new Set(), retry: true }),
  );

const WRITTEN: ReportSkill[] = [
  { name: "code-review", state: "written" },
  { name: "commit-message", state: "written" },
];

const meta = {
  title: "DeployState/WrittenTo",
  component: WrittenTo,
} satisfies Meta<typeof WrittenTo>;

export default meta;

type Story = StoryObj<typeof meta>;

export const ToolNotDetected: Story = {
  args: { rows: rows([claude(WRITTEN), codex([], false)]) },
};

export const OneFolderShort: Story = {
  args: {
    rows: rows([
      claude(WRITTEN),
      codex([
        { name: "code-review", state: "written" },
        { name: "commit-message", state: "missing" },
      ]),
    ]),
  },
};

export const MixedOutcomes: Story = {
  args: {
    rows: rows([
      claude(WRITTEN),
      codex([
        {
          name: "generate-integration-tests-for-the-payments-service-webhook-flow",
          state: "missing",
        },
        { name: "code-review", state: "not-updated", stillAt: "v1.1.0" },
        { name: "commit-message", state: "not-confirmed" },
      ]),
    ]),
  },
};

export const NotConfirmed: Story = {
  args: {
    rows: folderRows([claude([]), codex([])], () => unconfirmedLine),
  },
};
