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
    bar: null,
    lead: null,
    stoppedHalfway: false,
    groups: [
      {
        tone: "failed",
        label: "Failed",
        landed: false,
        rows: [
          {
            name: "research",
            problem: {
              tone: "failed",
              label: "Deploy not confirmed",
              message:
                "The Maestro server didn't respond. Deploy to this target again.",
            },
          },
        ],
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
        tone: "neutral",
        label: "Already up to date",
        landed: false,
        rows: [{ name: "wayfinder" }],
      },
      {
        tone: "good",
        label: "Deployed",
        landed: true,
        rows: [
          { name: "grilling", version: "v1.4.0" },
          { name: "domain-modeling", version: "v1.4.0" },
          { name: "prototype", version: "v1.4.0" },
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
    bar: null,
    lead: null,
    stoppedHalfway: false,
    groups: [
      {
        tone: "failed",
        label: "Not proposed",
        landed: false,
        rows: [
          {
            name: "old-deploy",
            change: "Deletion",
            problem: {
              tone: "failed",
              label: "Push failed",
              message: "Select Propose change again to retry.",
            },
          },
        ],
      },
      {
        tone: "attention",
        label: "Pull request missing",
        landed: false,
        rows: [
          {
            name: "pr-body",
            change: "Addition",
            problem: {
              tone: "attention",
              label: "Pull request missing",
              message: "Close this dialog, then select Create pull request.",
              detail:
                "The proposal branch is on GitHub without a pull request.",
            },
          },
        ],
      },
      {
        tone: "good",
        label: "Proposed",
        landed: true,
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
    bar: null,
    lead: null,
    stoppedHalfway: false,
    groups: [
      {
        tone: "good",
        label: "Deployed",
        landed: true,
        rows: [
          { name: "grilling", version: "v1.4.0" },
          { name: "domain-modeling", version: "v1.4.0" },
          { name: "prototype", version: "v1.4.0" },
        ],
      },
    ],
  },
};
