import type { Meta, StoryObj } from "@storybook/react-vite";
import { Button } from "./button";
import { DialogGroupHeading } from "./dialog-group-heading";
import { DIALOG_LIST, DialogRow } from "./dialog-row";
import { machine, phrase } from "./phrase";

const LONG_FOLDER = machine(
  "/Users/developer/Projects/acme/platform-services/.claude/skills/workflow-commit",
);

const meta = {
  title: "Shell/DialogRow",
  component: DialogRow,
  decorators: [
    (Story) => (
      <div className="flex w-full max-w-dialog-frame flex-col border-edge border-y bg-gray-2">
        <Story />
      </div>
    ),
  ],
  args: {
    lead: null,
    name: "tdd",
    trailing: null,
    problem: null,
    problemTrigger: "silent",
    problemId: undefined,
    under: null,
    consent: [],
    tone: "neutral",
  },
  render: (args) => (
    <ul className={DIALOG_LIST}>
      <DialogRow {...args} />
    </ul>
  ),
} satisfies Meta<typeof DialogRow>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Plain: Story = {};

export const WithTrailingValue: Story = {
  args: {
    trailing: <span className="text-gray-11 text-meta">Changed</span>,
  },
};

export const WithConsent: Story = {
  args: {
    trailing: <span className="text-gray-11 text-meta">Changed</span>,
    consent: [
      {
        label: "Discard local edits in ~/.claude/skills",
        sentence:
          "tdd has local edits. This update replaces them with release v0.3.4.",
        checked: false,
        disabled: false,
        onToggle: () => {},
      },
    ],
  },
};

export const FailedProblem: Story = {
  args: {
    name: "workflow-commit",
    problem: {
      tone: "failed",
      label: "Skill folder in the way",
      message: phrase`Rename or move ${LONG_FOLDER}, then deploy again.`,
      detail: "A hand-made skill folder already uses this name.",
    },
  },
};

export const AttentionProblem: Story = {
  args: {
    name: "workflow-commit",
    problem: {
      tone: "attention",
      label: "Local edits",
      message: phrase`Import the edits in ${LONG_FOLDER} first.`,
      detail: "Deploying would overwrite them.",
    },
  },
};

export const ProblemWithAction: Story = {
  args: {
    ...FailedProblem.args,
    trailing: (
      <Button variant="quiet" size="sm" className="shrink-0" onClick={() => {}}>
        Deploy workflow-commit again
      </Button>
    ),
  },
};

export const Groups: Story = {
  render: () => (
    <>
      <section>
        <DialogGroupHeading
          as="h3"
          label="To deploy"
          count={2}
          dot={null}
          note={null}
          fold={null}
        />
        <ul className={DIALOG_LIST}>
          {["grilling", "prototype"].map((name) => (
            <DialogRow
              key={name}
              lead={null}
              name={name}
              trailing={null}
              problem={null}
              problemTrigger="silent"
              problemId={undefined}
              under={null}
              consent={[]}
              tone="neutral"
            />
          ))}
        </ul>
      </section>
      <section className="border-divider border-t">
        <DialogGroupHeading
          as="h3"
          label="Already up to date"
          count={1}
          dot={null}
          note={null}
          fold={null}
        />
        <ul className={DIALOG_LIST}>
          <DialogRow
            lead={null}
            name="wayfinder"
            trailing={null}
            problem={null}
            problemTrigger="silent"
            problemId={undefined}
            under={null}
            consent={[]}
            tone="neutral"
          />
        </ul>
      </section>
    </>
  ),
};

export const ReportGroups: Story = {
  render: () => (
    <>
      <section>
        <DialogGroupHeading
          as="h3"
          label="Not proposed"
          count={1}
          dot="failed"
          note={null}
          fold={null}
        />
        <ul className={DIALOG_LIST}>
          <DialogRow
            lead={null}
            name="commit-message"
            trailing={null}
            problem={null}
            problemTrigger="silent"
            problemId={undefined}
            under={null}
            consent={[]}
            tone="neutral"
          />
        </ul>
      </section>
      <section className="border-divider border-t">
        <DialogGroupHeading
          as="h3"
          label="Proposed"
          count={2}
          dot="good"
          note={null}
          fold={null}
        />
        <ul className={DIALOG_LIST}>
          {[
            "code-review",
            "release-notes-for-the-quarterly-harness-update",
          ].map((name) => (
            <DialogRow
              key={name}
              lead={null}
              name={name}
              trailing={
                <span className="text-gray-11 text-meta">
                  Pull request #214
                </span>
              }
              problem={null}
              problemTrigger="silent"
              problemId={undefined}
              under={null}
              consent={[]}
              tone="neutral"
            />
          ))}
        </ul>
      </section>
    </>
  ),
};
