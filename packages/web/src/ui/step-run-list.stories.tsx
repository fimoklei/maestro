import type { Meta, StoryObj } from "@storybook/react-vite";
import { DialogRow } from "./dialog-row";
import { StepRunList } from "./step-run-list";

type Row = { name: string; reason: string; step?: string };

const meta = {
  title: "Shell/StepRunList",
  component: StepRunList<Row>,
  args: {
    tone: "failed",
    renderRow: (row: Row) => (
      <DialogRow
        key={row.name}
        lead={null}
        name={row.name}
        trailing={<span className="text-gray-11 text-meta">{row.reason}</span>}
        problem={null}
        under={null}
        consent={[]}
        tone="failed"
      />
    ),
  },
  decorators: [
    (Story) => (
      <div className="flex w-full max-w-dialog-frame flex-col border-edge border-y bg-gray-2">
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof StepRunList<Row>>;

export default meta;

type Story = StoryObj<typeof meta>;

const RESTORE = "First select Deploy skill to restore the released files.";

export const SharedStep: Story = {
  args: {
    rows: [
      { name: "/dev/acme-web", reason: "Local edits", step: RESTORE },
      { name: "/dev/acme-api", reason: "Edits in your clone", step: RESTORE },
      { name: "/dev/legacy-etl", reason: "Repository not registered" },
    ],
  },
};

export const OneRowOneStep: Story = {
  args: {
    rows: [
      {
        name: "Global",
        reason: "Other skills have local edits",
        step: "Removing would overwrite their edits. On Deploy-state, select Import local edits first.",
      },
    ],
  },
};
