import type { ReleasePlan } from "@maestro/core";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { ReleaseDialog } from "./release-dialog";

const PLAN: ReleasePlan = {
  delta: [
    {
      type: "skill",
      kind: "added",
      change: "addition",
      name: "research",
      author: "Grace",
    },
    {
      type: "skill",
      kind: "changed",
      change: "edit",
      name: "tdd",
      author: "Ada",
    },
    {
      type: "skill",
      kind: "renamed",
      change: "rename",
      name: "test-first",
      previousName: "tdd-legacy",
      author: "Ada",
    },
    {
      type: "skill",
      kind: "removed",
      change: "deletion",
      name: "grilling",
      author: "Linus",
    },
  ],
  previousTag: "v1.2.3",
  previousTagCommit: "fedcba9876543210fedcba9876543210fedcba98",
  proposedStep: "major",
  reason: "A skill was deleted or renamed.",
  versions: { major: "v2.0.0", minor: "v1.3.0", patch: "v1.2.4" },
  revision: "0123456789abcdef0123456789abcdef01234567",
  defaultBranch: "main",
  findings: [],
  blocked: null,
};

const meta = {
  title: "Harness/ReleaseDialog",
  component: ReleaseDialog,
  args: {
    origin: "github.com/acme/harness",
    onClose: () => {},
    onPublish: () => {},
    publishing: false,
    publishError: null,
    load: { kind: "ready", plan: PLAN },
    inFlight: [],
  },
} satisfies Meta<typeof ReleaseDialog>;

export default meta;

type Story = StoryObj<typeof meta>;

export const MajorProposed: Story = {};

export const ChangesInFlight: Story = {
  args: {
    inFlight: [
      { type: "skill", name: "research" },
      { type: "prompt", name: "standup" },
    ],
  },
};

// The first release: no previous tag, proposed at v0.1.0, everything added.
export const FirstRelease: Story = {
  args: {
    load: {
      kind: "ready",
      plan: {
        ...PLAN,
        previousTag: null,
        proposedStep: "minor",
        reason: "First release.",
        versions: { major: "v1.0.0", minor: "v0.1.0", patch: "v0.0.1" },
        delta: [
          {
            type: "skill",
            kind: "added",
            change: "addition",
            name: "research",
            author: "Grace",
          },
          {
            type: "skill",
            kind: "added",
            change: "addition",
            name: "tdd",
            author: "Ada",
          },
        ],
        findings: [],
      },
    },
  },
};

// Advisory structural findings ride alongside the plan without disabling it.
export const WithFindings: Story = {
  args: {
    inFlight: [{ type: "skill", name: "tdd" }],
    load: {
      kind: "ready",
      plan: {
        ...PLAN,
        proposedStep: "patch",
        reason: "No skill was added, deleted or renamed.",
        delta: [
          {
            type: "skill",
            kind: "changed",
            change: "edit",
            name: "tdd",
            author: "Ada",
          },
        ],
        findings: [
          { skill: "grilling", problem: "missing-manifest" },
          { skill: "research", problem: "invalid-frontmatter" },
          { skill: "tdd", problem: "empty-description" },
        ],
      },
    },
  },
};

// Nothing merged since the last release: a quiet plan the author can still
// cut, and one that says so rather than claiming a change.
export const NoChanges: Story = {
  args: {
    load: {
      kind: "ready",
      plan: {
        ...PLAN,
        proposedStep: "patch",
        reason: "Nothing has changed since the last release.",
        delta: [],
        findings: [],
        blocked: "empty-delta",
      },
    },
  },
};

export const NoChangesFirstRelease: Story = {
  args: {
    load: {
      kind: "ready",
      plan: {
        ...PLAN,
        previousTag: null,
        previousTagCommit: null,
        proposedStep: "minor",
        reason: "First release.",
        delta: [],
        findings: [],
        blocked: "empty-delta",
      },
    },
  },
};

export const RootSkillFile: Story = {
  args: {
    load: {
      kind: "ready",
      plan: { ...PLAN, findings: [], blocked: "root-skill-file" },
    },
  },
};

export const RootSkillFileWithFindings: Story = {
  args: {
    load: {
      kind: "ready",
      plan: {
        ...PLAN,
        findings: [
          { skill: "grilling", problem: "missing-manifest" },
          { skill: "research", problem: "invalid-frontmatter" },
        ],
        blocked: "root-skill-file",
      },
    },
  },
};

export const Loading: Story = {
  args: { load: { kind: "loading" } },
};

export const CouldNotPlan: Story = {
  args: {
    load: {
      kind: "error",
      notice: {
        level: "error",
        label: "No answer from GitHub",
        message: "Select Re-read Harness, then Create a release again.",
        detail: "A release plan is measured against what GitHub holds.",
      },
    },
  },
};

export const Publishing: Story = {
  args: { publishing: true },
};

export const PublishFailed: Story = {
  args: {
    publishError: {
      level: "error",
      label: "Version number taken",
      message:
        "Maestro rebuilt the plan against the newest release. Check it, then Publish release.",
    },
  },
};
