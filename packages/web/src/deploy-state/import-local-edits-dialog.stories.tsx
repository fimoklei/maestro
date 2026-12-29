import type { Meta, StoryObj } from "@storybook/react-vite";
import { HttpError } from "../api/http";
import { localEditsImportNotice } from "./import-local-edits-copy";
import { ImportLocalEditsDialog } from "./import-local-edits-dialog";

const SKILLS = [
  { name: "code-review", refusal: null },
  { name: "tdd", refusal: null },
];

const meta = {
  title: "DeployState/ImportLocalEditsDialog",
  component: ImportLocalEditsDialog,
  args: {
    targetName: "…/me/project",
    skills: SKILLS,
    checked: new Set(["code-review", "tdd"]),
    checksChanged: false,
    onToggle: () => {},
    selections: new Map(),
    onSelect: () => {},
    isRunning: false,
    outcomes: null,
    failure: null,
    onCancel: () => {},
    onConfirm: () => {},
  },
} satisfies Meta<typeof ImportLocalEditsDialog>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Checking: Story = { args: { skills: null } };

export const AllChecked: Story = {};

export const NoneSelected: Story = { args: { checked: new Set() } };

export const Importing: Story = { args: { isRunning: true } };

export const WithRefused: Story = {
  args: {
    skills: [
      { name: "code-review", refusal: null },
      { name: "tdd", refusal: "deployed-copy" },
      { name: "grilling", refusal: "replaces-own-change" },
    ],
    checked: new Set(["code-review"]),
  },
};

export const UndoesNewerChanges: Story = {
  args: {
    skills: [
      { name: "code-review", refusal: null },
      { name: "tdd", refusal: null, undoesNewerSince: "v0.3.5" },
      { name: "grilling", refusal: "deployed-copy" },
    ],
    checked: new Set(["code-review", "tdd"]),
  },
};

export const CopiesDiffer: Story = {
  args: {
    targetName: "Global",
    skills: [
      {
        name: "code-review",
        refusal: null,
        folders: [
          "~/.claude/skills/code-review",
          "~/.agents/skills/code-review",
        ],
      },
      { name: "tdd", refusal: null },
    ],
    checked: new Set(["tdd"]),
  },
};

export const NoSkillQualifies: Story = {
  args: {
    skills: [{ name: "tdd", refusal: "unverified" }],
    checked: new Set(),
  },
};

export const NoLocalEdits: Story = { args: { skills: [] } };

export const PartlyImported: Story = {
  args: {
    outcomes: [
      { name: "code-review", refusal: null },
      { name: "tdd", refusal: "source-changed" },
    ],
  },
};

export const SeveralReasonsBesideAnImport: Story = {
  args: {
    outcomes: [
      { name: "code-review", refusal: null },
      { name: "tdd", refusal: "source-unreadable" },
      { name: "grilling", refusal: "source-unreadable" },
      { name: "prototype", refusal: "origin-unproven" },
    ],
  },
};

export const OneCauseStoppedEverySkill: Story = {
  args: {
    outcomes: [
      { name: "code-review", refusal: "destination-unsafe" },
      { name: "tdd", refusal: "destination-unsafe" },
    ],
  },
};

export const TwoCausesAndNothingImported: Story = {
  args: {
    outcomes: [
      { name: "code-review", refusal: "source-changed" },
      { name: "tdd", refusal: "replaces-own-change" },
    ],
  },
};

export const HarnessChanging: Story = {
  args: {
    failure: localEditsImportNotice(
      new HttpError(409, "unused", "import-in-progress"),
    ),
  },
};
