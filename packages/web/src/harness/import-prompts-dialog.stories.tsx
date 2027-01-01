import type { Meta, StoryObj } from "@storybook/react-vite";
import {
  CATEGORY_NOT_ADDED,
  CATEGORY_NOT_SET,
  categoryNotSetAfterImport,
} from "../categories/categories-copy";
import { ImportPromptsDialog } from "./import-prompts-dialog";

const IDLE_ADD = {
  run: async () => null,
  pending: false,
  refusal: null,
  reset: () => {},
};

const ROWS = [
  {
    key: "0",
    name: "release-notes",
    refusal: null,
    held: false,
    ownChange: false,
    fileCategory: "Docs",
  },
  {
    key: "1",
    name: "standup-notes",
    refusal: null,
    held: false,
    ownChange: false,
    fileCategory: null,
  },
  {
    key: "2",
    name: "commit-tips",
    refusal: null,
    held: true,
    ownChange: false,
    fileCategory: null,
  },
  {
    key: "3",
    name: "onboarding",
    refusal: "empty-description" as const,
    held: false,
    ownChange: false,
    fileCategory: null,
  },
];

const meta = {
  title: "Harness/ImportPromptsDialog",
  component: ImportPromptsDialog,
  args: {
    source: "files",
    switchSource: () => {},
    pasted: {
      draft: {
        name: "",
        frontmatter: "",
        description: "",
        text: "",
        example: "",
      },
      fieldErrors: {},
      part: "text",
      showPart: () => {},
      changed: false,
      leaveName: () => {},
      paste: () => false,
      edit: () => {},
      category: null,
      replace: null,
      failure: null,
    },
    checklist: {
      rows: ROWS,
      checked: new Set(["0", "1"]),
      toggle: () => {},
      picked: [
        { key: "0", replace: false, replaceOwnChange: false },
        { key: "1", replace: false, replaceOwnChange: false },
      ],
      // Each row shows the category its file names.
      rowCategory: (row) =>
        row.refusal === null
          ? {
              name: row.name,
              value: row.fileCategory,
              suggested: null,
              open: false,
              addRefusal: null,
              add: IDLE_ADD,
              toggleMenu: () => {},
              pick: () => {},
              closeMenu: () => {},
            }
          : null,
      categoryAdd: IDLE_ADD,
      saveCategories: async () => [],
    },
    running: false,
    report: null,
    failure: null,
    chooseFiles: async () => {},
    submit: () => {},
    startAnother: () => {},
    close: () => {},
  },
} satisfies Meta<typeof ImportPromptsDialog>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Checklist: Story = {};

export const CategoryRefused: Story = {
  args: {
    checklist: {
      ...meta.args.checklist,
      rowCategory: (row) => {
        const category = meta.args.checklist.rowCategory(row);
        return (
          category && {
            ...category,
            addRefusal: row.key === "0" ? null : CATEGORY_NOT_ADDED,
          }
        );
      },
    },
  },
};

export const PasteText: Story = {
  args: {
    source: "paste",
    pasted: {
      ...meta.args.pasted,
      draft: {
        name: "handoff-note",
        frontmatter: "",
        description: "Write a handoff note for the next agent.",
        text: "Summarise what you changed, what is still open, and the next step.",
        example: "",
      },
      changed: true,
      category: {
        value: null,
        suggested: null,
        onChange: () => {},
        add: meta.args.checklist.categoryAdd,
      },
    },
    checklist: {
      ...meta.args.checklist,
      rows: [
        {
          key: "pasted",
          name: "handoff-note",
          refusal: null,
          held: false,
          ownChange: false,
          fileCategory: null,
        },
      ],
      checked: new Set(["pasted"]),
    },
  },
};

export const Report: Story = {
  args: {
    report: {
      outcomes: [
        { name: "release-notes", imported: true, mode: "add" },
        { name: "commit-tips", imported: true, mode: "update" },
        { name: "standup-notes", imported: false, refusal: "prompt-taken" },
      ],
      unsavedCategories: [],
    },
  },
};

const UNSAVED = ["release-notes", "commit-tips"];

export const ReportedCategoriesNotSet: Story = {
  args: {
    report: {
      outcomes: UNSAVED.map((name) => ({
        name,
        imported: true as const,
        mode: "add" as const,
      })),
      unsavedCategories: [
        {
          tone: "failed",
          label: CATEGORY_NOT_SET,
          landed: false,
          rows: UNSAVED.map((name) => ({
            name,
            problem: {
              tone: "failed" as const,
              ...categoryNotSetAfterImport("prompt", UNSAVED.length),
            },
          })),
        },
      ],
    },
  },
};

export const OneCauseStoppedEveryPrompt: Story = {
  args: {
    report: {
      outcomes: ["release-notes", "standup-notes"].map((name) => ({
        name,
        imported: false,
        refusal: "write-failed",
      })),
      unsavedCategories: [],
    },
  },
};
