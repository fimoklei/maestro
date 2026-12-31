import type { BatchReport } from "@maestro/core";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { ProposeBatchDialog } from "./propose-batch-dialog";

const ran = (report: BatchReport) => ({
  phase: "report" as const,
  end: { kind: "ran" as const, report },
});

const pullRequest = (number: number) => ({
  state: "opened" as const,
  number,
  url: `https://github.com/acme/harness/pull/${number}`,
});

const meta = {
  title: "Harness/ProposeBatchDialog",
  component: ProposeBatchDialog,
  args: {
    items: [
      {
        type: "skill",
        name: "code-review",
        change: "addition",
        seenRemoteTree: null,
      },
      {
        type: "skill",
        name: "commit-message",
        change: "addition",
        seenRemoteTree: null,
      },
      { type: "skill", name: "tdd", change: "edit", seenRemoteTree: null },
      {
        type: "prompt",
        name: "release-notes",
        change: "addition",
        seenRemoteTree: null,
      },
    ],
    origin: "acme/harness",
    step: { phase: "running", outcomes: [] },
    onClose: () => {},
  },
} satisfies Meta<typeof ProposeBatchDialog>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Running: Story = {};

// A batch with a deletion waits on its confirmation before it runs.
export const Confirming: Story = {
  args: {
    items: [
      {
        type: "skill",
        name: "code-review",
        change: "addition",
        seenRemoteTree: null,
      },
      { type: "skill", name: "tdd", change: "edit", seenRemoteTree: null },
      {
        type: "skill",
        name: "legacy-review",
        change: "deletion",
        seenRemoteTree: "9f2c1b7a",
      },
      {
        type: "skill",
        name: "old-deploy",
        change: "deletion",
        seenRemoteTree: "4b7e0d2c",
      },
    ],
    step: { phase: "confirming", onConfirm: () => {} },
  },
};

export const Filling: Story = {
  args: {
    step: {
      phase: "running",
      outcomes: [
        {
          type: "skill",
          name: "code-review",
          ok: true,
          branch: "maestro/code-review",
          compareUrl: "",
          pullRequest: pullRequest(214),
        },
        {
          type: "skill",
          name: "commit-message",
          ok: false,
          error: "promote-failed",
        },
        {
          type: "skill",
          name: "tdd",
          ok: true,
          branch: "maestro/tdd",
          compareUrl: "",
          pullRequest: { state: "missing", gh: "available" },
        },
      ],
    },
  },
};

export const FillingWithARefusedDeletion: Story = {
  args: {
    items: [
      { type: "skill", name: "tdd", change: "edit", seenRemoteTree: null },
      {
        type: "skill",
        name: "legacy-review",
        change: "deletion",
        seenRemoteTree: "9f2c1b7a",
      },
      {
        type: "skill",
        name: "old-deploy",
        change: "deletion",
        seenRemoteTree: "4b7e0d2c",
      },
    ],
    step: {
      phase: "running",
      outcomes: [
        { type: "skill", name: "tdd", ok: false, error: "push-elsewhere" },
        {
          type: "skill",
          name: "legacy-review",
          ok: false,
          error: "promote-failed",
        },
      ],
    },
  },
};

// One push failed; the rest each opened or updated its pull request.
export const Reported: Story = {
  args: {
    step: ran({
      proposed: [
        {
          type: "skill",
          name: "code-review",
          branch: "maestro/code-review",
          compareUrl: "",
          pullRequest: pullRequest(214),
        },
        {
          type: "skill",
          name: "tdd",
          branch: "maestro/tdd",
          compareUrl: "",
          pullRequest: { ...pullRequest(12), state: "updated" },
        },
        {
          type: "prompt",
          name: "release-notes",
          branch: "maestro/prompt.release-notes",
          compareUrl: "",
          pullRequest: pullRequest(215),
        },
      ],
      failed: [
        {
          error: "promote-failed",
          items: [{ type: "skill", name: "commit-message" }],
        },
      ],
      gh: "available",
    }),
  },
};

// No gh on the machine: every branch pushed, no pull request opened.
export const ReportedWithoutGh: Story = {
  args: {
    items: meta.args.items.slice(0, 3),
    step: ran({
      proposed: ["code-review", "commit-message", "tdd"].map((name) => ({
        type: "skill" as const,
        name,
        branch: `maestro/${name}`,
        compareUrl: `https://github.com/acme/harness/compare/main...maestro/${name}?expand=1`,
        pullRequest: { state: "missing" as const, gh: "absent" as const },
      })),
      failed: [],
      gh: "absent",
    }),
  },
};

// gh answered, but one pull request did not open.
export const ReportedOneMissing: Story = {
  args: {
    items: meta.args.items.filter(({ name }) =>
      ["code-review", "tdd"].includes(name),
    ),
    step: ran({
      proposed: [
        {
          type: "skill",
          name: "code-review",
          branch: "maestro/code-review",
          compareUrl:
            "https://github.com/acme/harness/compare/main...maestro/code-review?expand=1",
          pullRequest: { state: "missing", gh: "available" },
        },
        {
          type: "skill",
          name: "tdd",
          branch: "maestro/tdd",
          compareUrl: "",
          pullRequest: pullRequest(12),
        },
      ],
      failed: [],
      gh: "available",
    }),
  },
};

export const ReportedWithoutGhBesideAFailure: Story = {
  args: {
    step: ran({
      proposed: ["code-review", "tdd"].map((name) => ({
        type: "skill" as const,
        name,
        branch: `maestro/${name}`,
        compareUrl: `https://github.com/acme/harness/compare/main...maestro/${name}?expand=1`,
        pullRequest: { state: "missing" as const, gh: "absent" as const },
      })),
      failed: [
        {
          error: "source-changed",
          items: [{ type: "skill", name: "commit-message" }],
        },
        {
          error: "proposed-by-other",
          items: [{ type: "prompt", name: "release-notes" }],
        },
      ],
      gh: "absent",
    }),
  },
};

export const OneCauseStoppedEveryChange: Story = {
  args: {
    items: ["code-review", "commit-message", "tdd"].map((name) => ({
      type: "skill" as const,
      name,
      change: "edit" as const,
      seenRemoteTree: null,
    })),
    step: ran({
      proposed: [],
      failed: [
        {
          error: "push-elsewhere",
          items: ["code-review", "commit-message", "tdd"].map((name) => ({
            type: "skill" as const,
            name,
          })),
        },
      ],
      gh: "available",
    }),
  },
};

export const ReportedAfterRestart: Story = {
  args: {
    step: {
      phase: "report",
      end: {
        kind: "restarted",
        report: {
          outcome: "read",
          proposed: [
            {
              type: "skill",
              name: "code-review",
              pullRequest: {
                number: 26,
                url: "https://github.com/acme/harness/pull/26",
              },
            },
          ],
          missing: [{ type: "skill", name: "commit-message" }],
          notProposed: [
            { type: "skill", name: "tdd" },
            { type: "prompt", name: "release-notes" },
          ],
        },
      },
    },
  },
};

// A ticked deletion has no copy in the next release: the confirm is blocked.
export const ConfirmingBlocked: Story = {
  args: {
    step: { phase: "confirming", onConfirm: () => {} },
    items: [
      {
        type: "skill",
        name: "code-review",
        change: "addition",
        seenRemoteTree: null,
      },
      {
        type: "skill",
        name: "old-deploy",
        change: "deletion",
        seenRemoteTree: null,
      },
    ],
  },
};

// Another Harness write held the lock: nothing ran.
export const Refused: Story = {
  args: {
    step: {
      phase: "failed",
      failure: {
        level: "error",
        label: "Harness busy",
        message:
          "Wait for that change to finish, then select Propose changes again.",
      },
    },
  },
};
