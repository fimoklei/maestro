import type { Meta, StoryObj } from "@storybook/react-vite";
import { DialogTable } from "./dialog-table";

const meta = {
  title: "Shell/DialogTable",
  component: DialogTable,
  decorators: [
    (Story) => (
      <div className="flex w-full max-w-dialog-frame flex-col px-dialog">
        <Story />
      </div>
    ),
  ],
  args: {
    label: "Pending release",
    heading: { label: "Pending release", count: 4 },
    placement: "panel",
    columns: [
      { name: "Skill", width: null },
      { name: "Change", width: 24 },
      { name: "Author", width: 18 },
    ],
    rows: [
      {
        key: "research",
        cells: ["research", "Addition", "Grace"],
        problem: null,
      },
      { key: "tdd", cells: ["tdd", "Edit", "Ada"], problem: null },
      {
        key: "test-first",
        cells: ["tdd-legacy → test-first", "Rename", "Ada"],
        problem: null,
      },
      {
        key: "grilling",
        cells: ["grilling", "Deletion", "Linus"],
        problem: null,
      },
    ],
  },
} satisfies Meta<typeof DialogTable>;

export default meta;

type Story = StoryObj<typeof meta>;

export const OnThePanel: Story = {};

export const WithProblem: Story = {
  args: {
    heading: { label: "Pending release", count: 2 },
    rows: [
      {
        key: "tdd",
        cells: ["tdd", "Edit", "Ada"],
        problem: {
          tone: "attention",
          label: "Skill checks found issues",
          message: "tdd has an empty description.",
        },
      },
      {
        key: "grilling",
        cells: ["grilling", "Deletion", "Linus"],
        problem: null,
      },
    ],
  },
};
