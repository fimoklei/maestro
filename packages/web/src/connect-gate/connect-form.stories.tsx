import type { Meta, StoryObj } from "@storybook/react-vite";
import { HttpError } from "../api/http";
import { connectNotice } from "../inventory/connect-notice";
import { Card } from "../ui/card";
import type { FolderChooser } from "../ui/use-folder-chooser";
import { ConnectForm } from "./connect-form";

const chooser: FolderChooser = {
  available: true,
  busy: false,
  notice: null,
  browse: () => {},
};

const meta = {
  title: "Connect Gate/ConnectForm",
  component: ConnectForm,
  args: {
    path: "https://github.com/acme/harness",
    onPathChange: () => {},
    pathChooser: chooser,
    onSubmit: () => {},
  },
  decorators: [
    (Story) => (
      <div className="max-w-[640px]">
        <Card padded>
          <Story />
        </Card>
      </div>
    ),
  ],
} satisfies Meta<typeof ConnectForm>;

export default meta;

type Story = StoryObj<typeof meta>;

export const GitHubUrl: Story = {};

export const FolderInTheWay: Story = {
  args: {
    notice: connectNotice(
      new HttpError(409, "", "destination-occupied", {
        path: "/Users/me/.maestro/harnesses/acme/harness",
      }),
    ),
  },
};

export const CloneDiffersFromGitHub: Story = {
  args: {
    notice: connectNotice(
      new HttpError(409, "", "clone-differs-from-github", {
        path: "/Users/me/.maestro/harnesses/acme/harness",
      }),
    ),
  },
};

export const CloneFailed: Story = {
  args: { notice: connectNotice(new HttpError(422, "", "clone-failed")) },
};

export const PathRefused: Story = {
  args: {
    path: "/Users/me/Projects/local-only",
    notice: {
      level: "error",
      label: "No GitHub origin",
      message: "Point the clone's origin at GitHub, or choose another clone.",
      detail:
        "Deploys read versions from GitHub tags, so the origin must be https or ssh.",
    },
  },
};

export const ScaffoldOffer: Story = {
  args: {
    path: "/Users/me/Projects/new-harness",
    notice: {
      level: "info",
      label: "Harness scaffold available",
      message:
        "Scaffold the Harness, and Maestro pushes the first commit to the default branch.",
      detail: "Maestro would scaffold it into /Users/me/Projects/new-harness.",
      action: { label: "Scaffold the Harness", onClick: () => {} },
    },
  },
};

export const Connecting: Story = { args: { isPending: true } };
