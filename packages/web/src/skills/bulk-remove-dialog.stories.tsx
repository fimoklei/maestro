import type { Meta, StoryObj } from "@storybook/react-vite";
import {
  OTHER_SKILLS_EDITED,
  OTHER_SKILLS_EDITED_STEP,
  PINNED_EDITS_STEP,
  RESTORE_RELEASED_FILES_STEP,
} from "../deploy-state/remove-edits-notice-copy";
import { BulkRemoveDialog } from "./bulk-remove-dialog";
import type { BulkRemoveDialogView } from "./bulk-remove-dialog-view";

const allClean: BulkRemoveDialogView = {
  kind: "grouped",
  clean: {
    label: "4 targets without local edits",
    message: "Only the deployed files are removed.",
  },
  cost: [],
  refused: [],
  removableCount: 4,
  confirmLabel: "remove from 4 →",
};

const meta = {
  title: "Skills/BulkRemoveDialog",
  component: BulkRemoveDialog,
  args: {
    skillName: "tdd",
    targetCount: 4,
    view: allClean,
    isRemoving: false,
    report: null,
    onCancel: () => {},
    onConfirm: () => {},
  },
} satisfies Meta<typeof BulkRemoveDialog>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Checking: Story = {
  args: {
    view: { kind: "checking", line: "checking 4 targets — 1 answered" },
  },
};

export const AllClean: Story = {};

export const LosesWork: Story = {
  args: {
    targetCount: 5,
    view: {
      kind: "grouped",
      clean: {
        label: "2 targets without local edits",
        message: "Only the deployed files are removed.",
      },
      cost: [
        {
          label: "/dev/acme-api",
          version: "v1.0.0",
          reason: "Nothing recorded. May lose work.",
        },
        {
          label: "/dev/design-tokens",
          version: "v1.2.0",
          reason: "Check didn't run",
        },
        {
          label: "/dev/docs-site",
          version: "v1.2.0",
          reason: "Overwrites 2 unverified skills",
        },
      ],
      refused: [],
      removableCount: 5,
      confirmLabel: "Remove from 5 targets · 3 may lose work",
    },
  },
};

export const CannotBeRemoved: Story = {
  args: {
    view: {
      kind: "grouped",
      clean: {
        label: "3 targets without local edits",
        message: "Only the deployed files are removed.",
      },
      cost: [],
      refused: [
        {
          label: "/dev/legacy-etl",
          reason: "Repository not registered",
          step: null,
        },
        {
          label: "/dev/acme-web",
          reason: "Local edits",
          step: RESTORE_RELEASED_FILES_STEP,
        },
        {
          label: "/dev/design-tokens",
          reason: "Local edits",
          step: RESTORE_RELEASED_FILES_STEP,
        },
        {
          label: "/dev/docs-site",
          reason: "Local edits",
          step: PINNED_EDITS_STEP,
        },
      ],
      removableCount: 3,
      confirmLabel: "remove from 3 →",
    },
  },
};

export const OtherSkillsEdited: Story = {
  args: {
    targetCount: 2,
    view: {
      kind: "grouped",
      clean: null,
      cost: [],
      refused: [
        {
          label: "Global",
          reason: OTHER_SKILLS_EDITED,
          step: OTHER_SKILLS_EDITED_STEP,
        },
        {
          label: "/dev/acme-web",
          reason: OTHER_SKILLS_EDITED,
          step: OTHER_SKILLS_EDITED_STEP,
        },
      ],
      removableCount: 0,
      confirmLabel: "Remove from 0 targets",
    },
  },
};

export const Running: Story = {
  args: { isRemoving: true },
};

export const OutcomeUnknown: Story = {
  args: {
    report: {
      kind: "outcome-unknown",
      label: "Outcome unknown",
      message:
        "The run's outcome is unrecorded. Check the targets before removing again.",
      detail: "The Maestro server didn't respond.",
    },
  },
};

export const ReportClean: Story = {
  args: {
    report: {
      kind: "report",
      heading: "Removed from 4 targets",
      removed: ["global", "/dev/acme-web", "/dev/acme-api", "/dev/legacy-etl"],
      leftAlone: [],
    },
  },
};

export const ReportPartial: Story = {
  args: {
    report: {
      kind: "report",
      heading: "Removed from 2 of 4 targets",
      removed: ["global", "/dev/acme-web"],
      leftAlone: [
        {
          label: "/dev/acme-api",
          outcome: "failed",
          reason: "Target busy — still there",
          step: null,
        },
        {
          label: "/dev/legacy-etl",
          outcome: "refused",
          reason: "Local edits",
          step: RESTORE_RELEASED_FILES_STEP,
        },
        {
          label: "/dev/design-tokens",
          outcome: "refused",
          reason: "Local edits",
          step: RESTORE_RELEASED_FILES_STEP,
        },
        {
          label: "Global",
          outcome: "refused",
          reason: OTHER_SKILLS_EDITED,
          step: OTHER_SKILLS_EDITED_STEP,
        },
      ],
    },
  },
};

export const ReportNeverStarted: Story = {
  args: {
    report: {
      kind: "never-started",
      label: "Run not started",
      message: "Nothing was removed anywhere. Confirm the removal again.",
      detail: "The Maestro server refused the request.",
    },
  },
};
