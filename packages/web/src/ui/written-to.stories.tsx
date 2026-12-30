import type { Meta, StoryObj } from "@storybook/react-vite";
import { WrittenTo, type WrittenToRow } from "./written-to";

const CLAUDE: WrittenToRow = {
  path: "~/.claude/skills",
  muted: false,
  fact: "2 skills deployed",
  problem: null,
};

const CODEX: WrittenToRow = {
  path: "~/.agents/skills",
  muted: false,
  fact: "1 of 2 skills deployed",
  problem: {
    tone: "failed",
    label: "Missing",
    message: "Select Retry deploy to run the deploy again.",
    detail: "commit-message isn't in this folder.",
  },
};

const meta = {
  title: "Shell/WrittenTo",
  component: WrittenTo,
} satisfies Meta<typeof WrittenTo>;

export default meta;

type Story = StoryObj<typeof meta>;

export const ToolNotDetected: Story = {
  args: {
    rows: [
      CLAUDE,
      {
        path: CODEX.path,
        muted: true,
        fact: "Codex not detected · not written",
        problem: null,
      },
    ],
  },
};

export const OneFolderShort: Story = { args: { rows: [CLAUDE, CODEX] } };

export const MixedOutcomes: Story = {
  args: {
    rows: [
      CLAUDE,
      {
        ...CODEX,
        fact: "0 of 3 skills deployed",
        problem: {
          tone: "failed",
          label: "Deploy incomplete",
          message: "Select Retry deploy to run the deploy again.",
          detail:
            "generate-integration-tests-for-the-payments-service-webhook-flow isn't in this folder. code-review is still at v1.1.0. Maestro couldn't read commit-message back.",
        },
      },
    ],
  },
};

export const NotConfirmed: Story = {
  args: {
    rows: [CLAUDE, CODEX].map(({ path }) => ({
      path,
      muted: false,
      fact: "Not confirmed",
      problem: null,
    })),
  },
};
