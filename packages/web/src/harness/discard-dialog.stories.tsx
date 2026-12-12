import type { Meta, StoryObj } from "@storybook/react-vite";
import { DiscardDialog } from "./discard-dialog";

const meta = {
  title: "Harness/DiscardDialog",
  component: DiscardDialog,
  args: {
    type: "skill",
    name: "code-review",
    path: ".apm/skills/code-review",
    check: { kind: "read", effect: "replaced" },
    onClose: () => {},
    onConfirm: () => {},
    discarding: false,
    discardError: null,
  },
} satisfies Meta<typeof DiscardDialog>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Ready: Story = {};

export const Checking: Story = {
  args: { check: { kind: "checking" } },
};

export const CheckRefused: Story = {
  args: {
    check: {
      kind: "refused",
      notice: {
        level: "error",
        label: "Couldn't read your clone",
        message:
          "Nothing was discarded. Select Close, then select Discard change again.",
      },
    },
  },
};

export const Discarding: Story = {
  args: { discarding: true },
};

// A proposal branch appeared after the dialog opened: the edit stays.
export const Refused: Story = {
  args: {
    discardError: {
      level: "error",
      label: "Change already proposed",
      message:
        "Nothing was discarded. Select Re-read Harness to see the skill as it is now.",
      detail: "code-review now has a proposal branch or pull request.",
    },
  },
};
