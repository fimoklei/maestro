import type { Meta, StoryObj } from "@storybook/react-vite";
import { MemoryRouter } from "react-router";
import { HttpError } from "../api/http";
import { promptReadNotice } from "../harness/prompt-copy";
import {
  COPY_EXAMPLE,
  COPY_PROMPT,
  DELETE_PROMPT,
  EDIT_PROMPT,
  SET_CATEGORY,
} from "../ui/control-labels";
import { PromptDetailPane } from "./prompt-detail-pane";
import { NOT_COPIED } from "./prompts-copy";

const meta = {
  title: "Prompts/PromptDetailPane",
  component: PromptDetailPane,
  args: {
    prompt: {
      type: "prompt",
      name: "pr-review",
      description:
        "Review a pull request against its issue and our copy rules.",
      path: ".maestro/prompts/pr-review.md",
      pendingRelease: null,
      text: "Review the pull request at [PR LINK].\n\nRead the diff and the linked issue first.\n\n$ARGUMENTS",
      example: "",
      nameValid: true,
    },
    waiting: null,
    latestRelease: { known: true, version: "v1.4.0" },
    category: "Planning",
    footMenu: null,
    copyRefused: null,
    readRefusal: null,
    onCopy: () => {},
    footItems: [
      { label: COPY_PROMPT, onSelect: () => {} },
      { label: EDIT_PROMPT, edit: true, onSelect: () => {} },
      { label: SET_CATEGORY, onSelect: () => {} },
      { label: DELETE_PROMPT, danger: true, onSelect: () => {} },
    ],
    onClose: () => {},
    getTriggerElement: () => null,
  },
  decorators: [
    (Story) => (
      <div style={{ height: 640, display: "flex" }}>
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof PromptDetailPane>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Released: Story = {};

// The Prompt / Example switch takes the block heading's place.
export const WithExample: Story = {
  args: {
    prompt: {
      ...meta.args.prompt,
      example:
        "Review the pull request at github.com/acme/app/pull/482.\n\nRead the diff and the linked issue first.\n\nFocus on the retry loop in the sync job.",
    },
  },
};

export const NameNotValid: Story = {
  args: {
    prompt: {
      type: "prompt",
      name: "Review_PR",
      description: "",
      path: ".maestro/prompts/Review_PR.md",
      pendingRelease: null,
      text: "Check the pull request at [PR LINK].",
      example: "",
      nameValid: false,
    },
  },
};

export const CopyRefused: Story = {
  args: { copyRefused: { level: "error", ...NOT_COPIED.text } },
};

// Copy example sits behind the foot's ⋯; only the example's refusal shows.
export const ExampleCopyRefused: Story = {
  args: {
    ...WithExample.args,
    copyRefused: { level: "error", ...NOT_COPIED.example },
    footItems: [
      { label: COPY_PROMPT, onSelect: () => {} },
      { label: COPY_EXAMPLE, onSelect: () => {} },
      { label: EDIT_PROMPT, edit: true, onSelect: () => {} },
      { label: SET_CATEGORY, onSelect: () => {} },
      { label: DELETE_PROMPT, danger: true, onSelect: () => {} },
    ],
  },
};

export const NotInClone: Story = {
  args: {
    readRefusal: promptReadNotice(
      new HttpError(404, "refused", "prompt-missing"),
      {
        name: "pr-review",
        origin: "github.com/acme/harness",
        localDeletion: true,
      },
    ),
  },
};

// The next-step sentence links the Harness screen, so it needs a router.
export const PendingRename: Story = {
  args: {
    waiting: {
      type: "prompt",
      name: "pr-review",
      stage: "pending-release",
      change: "rename",
      renamedTo: "pr-check",
    },
  },
  decorators: [
    (Story) => (
      <MemoryRouter>
        <Story />
      </MemoryRouter>
    ),
  ],
};

export const DeletionNotYetProposed: Story = {
  args: {
    waiting: {
      type: "prompt",
      name: "pr-review",
      stage: "pending-proposal",
      change: "deletion",
      renamedTo: null,
    },
  },
  decorators: PendingRename.decorators,
};
