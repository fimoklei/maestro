import type { Meta, StoryObj } from "@storybook/react-vite";
import { EditPromptDialog } from "./edit-prompt-dialog";
import { NOTHING_CHANGED } from "./prompt-copy";

const meta = {
  title: "Harness/EditPromptDialog",
  component: EditPromptDialog,
  args: {
    draft: {
      name: "review-pr",
      description: "Review a pull request.",
      text: "Review [PR LINK] for $ARGUMENTS.",
      example: "",
    },
    fieldErrors: {},
    changed: false,
    phase: "idle",
    outcome: false,
    failure: null,
    part: "text",
    showPart: () => {},
    edit: () => {},
    paste: () => false,
    submit: () => {},
    close: () => {},
    unavailable: NOTHING_CHANGED,
    category: undefined,
    pickCategory: () => {},
    suggested: null,
    categoryAdd: {
      run: async () => null,
      pending: false,
      failed: false,
      reset: () => {},
    },
  },
} satisfies Meta<typeof EditPromptDialog>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Unchanged: Story = {};

export const LongName: Story = {
  args: {
    draft: {
      name: "review-a-pull-request-against-the-team-checklist-and-standards",
      description: "Review a pull request.",
      text: "Review [PR LINK] for $ARGUMENTS.",
      example: "",
    },
    changed: true,
    unavailable: null,
  },
};
