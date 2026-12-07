import type { Meta, StoryObj } from "@storybook/react-vite";
import { Report } from "./report";

const meta = {
  title: "Shell/Report",
  component: Report,
  decorators: [
    (Story) => (
      <div className="w-[608px]">
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof Report>;

export default meta;

type Story = StoryObj<typeof meta>;

// Worst first: Failed, Attention, Already up to date, Deployed.
export const Partial: Story = {
  args: {
    lead: null,
    groups: [
      {
        tone: "failed",
        label: "Failed",
        rows: [
          {
            name: "research",
            detail:
              "The Maestro server didn't respond. Deploy to this target again.",
          },
        ],
      },
      {
        tone: "attention",
        label: "Attention",
        rows: [
          {
            name: "tdd",
            notice: {
              label: "Local changes in deployed files",
              message:
                "Deploy this skill again to replace the local edits with the latest release.",
              detail: "The edits never went through the Harness.",
            },
            action: { label: "Deploy tdd again", onClick: () => {} },
          },
        ],
      },
      {
        tone: "neutral",
        label: "Already up to date",
        rows: [{ name: "wayfinder" }],
      },
      {
        tone: "good",
        label: "Deployed",
        rows: [
          { name: "grilling", detail: "v1.4.0" },
          { name: "domain-modeling", detail: "v1.4.0" },
          { name: "prototype", detail: "v1.4.0" },
        ],
      },
    ],
  },
};

const pullRequest = (number: number) => ({
  number,
  url: `https://github.com/acme/harness/pull/${number}`,
});

const proposed = (name: string, change: string, number: number) => ({
  name,
  change,
  pullRequest: pullRequest(number),
});

// A batch proposal: each row states its Change word, and a proposed row ends
// in its pull request.
export const Proposed: Story = {
  args: {
    lead: null,
    groups: [
      {
        tone: "failed",
        label: "Not proposed",
        rows: [
          {
            name: "old-deploy",
            change: "Deletion",
            detail:
              "The push to GitHub failed. Select Propose change again to retry.",
          },
        ],
      },
      {
        tone: "attention",
        label: "Pull request missing",
        rows: [
          {
            name: "pr-body",
            change: "Addition",
            detail:
              "The proposal branch is on GitHub without a pull request. Close this dialog, then select Create pull request.",
          },
        ],
      },
      {
        tone: "good",
        label: "Proposed",
        rows: [
          proposed("code-review", "Addition", 214),
          proposed("commit-message", "Addition", 215),
          proposed("tdd", "Addition", 216),
          proposed("write-spec", "Addition", 217),
          proposed("release-notes", "Addition", 218),
          proposed("standup-notes", "Addition", 219),
          proposed("legacy-review", "Deletion", 220),
        ],
      },
    ],
  },
};

// Nothing needed the reader: only the group that happened is drawn.
export const Clean: Story = {
  args: {
    lead: null,
    groups: [
      {
        tone: "good",
        label: "Deployed",
        rows: [
          { name: "grilling", detail: "v1.4.0" },
          { name: "domain-modeling", detail: "v1.4.0" },
          { name: "prototype", detail: "v1.4.0" },
        ],
      },
    ],
  },
};
