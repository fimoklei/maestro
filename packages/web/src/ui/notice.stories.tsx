import type { Meta, StoryObj } from "@storybook/react-vite";
import { Notice } from "./notice";
import { machine, named, phrase } from "./phrase";

const meta = {
  title: "UI/Notice",
  component: Notice,
  args: {
    trigger: "user-action",
  },
} satisfies Meta<typeof Notice>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Info: Story = {
  args: {
    notice: {
      level: "info",
      label: "no global tools detected",
      message:
        "Install Claude Code or Codex and start it once to deploy skills globally.",
    },
  },
};

export const Success: Story = {
  args: {
    notice: {
      level: "success",
      label: "deployed",
      message: "tdd v0.5.0 is now in Claude Code and Codex.",
    },
  },
};

// The one level where the consequence is a required prop.
export const Warning: Story = {
  args: {
    notice: {
      level: "warning",
      label: "the deployed copy has local edits",
      message: "Removing it deletes those edits.",
      action: { label: "remove anyway →", onClick: () => {} },
    },
  },
};

export const ErrorLevel: Story = {
  args: {
    notice: {
      level: "error",
      label: "the run never started",
      message: "Malformed request. Nothing was removed anywhere.",
    },
  },
};

// A sentence carrying an absolute path: the longest unbreakable run of text a
// notice ever holds, inside the 320px detail pane it renders in (#748).
export const WithPath: Story = {
  decorators: [
    (Story) => (
      <div style={{ width: 320 }}>
        <Story />
      </div>
    ),
  ],
  args: {
    notice: {
      level: "error",
      label: "Linked skill folder",
      message:
        "Nothing was written. Run rm /Users/developer/.claude/skills/workflow-commit and then deploy again.",
      detail: "Deleting the link doesn't delete the folder it points to.",
    },
  },
};

// What a stage row's Detail column holds: no fill and no outline.
export const Inline: Story = {
  args: {
    variant: "inline",
    trigger: "load",
    notice: {
      level: "info",
      label: "Newer change from a teammate",
      message:
        "Their version still stands. Pull it into your clone, then Propose change again.",
    },
  },
};

export const WholeRun: Story = {
  args: {
    notice: {
      level: "error",
      label: "Skill folder in the way",
      wholeRun: "Nothing was deployed.",
      message: "Rename the folder, then deploy again.",
      detail: "A hand-made skill folder already uses this name.",
    },
  },
};

export const HeadingAlone: Story = {
  args: {
    notice: {
      level: "info",
      label: "Your categories match the next release",
      message: null,
    },
  },
};

export const WholeRunWithoutMessage: Story = {
  args: {
    notice: {
      level: "error",
      label: "Change already finished",
      wholeRun: "Nothing was changed.",
      message: null,
    },
  },
};

export const WithAction: Story = {
  args: {
    notice: {
      level: "error",
      label: "the removal failed",
      message: "apm didn't confirm the removal.",
      detail: "retry removes only what is left",
      action: { label: "retry →", onClick: () => {} },
    },
  },
};

// The outcome of the reader's own action, stated in the panel.
export const Dismissible: Story = {
  args: {
    notice: {
      level: "success",
      label: "Release published",
      message: "Maestro tagged v1.3.0 and re-read Inventory.",
    },
    onDismiss: () => {},
  },
};

// A name and a machine value inside the sentences, set apart from the words.
export const NamesInSentences: Story = {
  args: {
    notice: {
      level: "warning",
      label: "Pull request #45 will delete research instead",
      message: phrase`${named("app/renovate")} opened it to propose changes to ${named("research")}. Delete skill replaces those changes with the deletion.`,
      detail: phrase`Deployed from release ${machine("v1.4.0")}.`,
    },
  },
};
