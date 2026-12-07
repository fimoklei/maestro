import {
  type PromptFile,
  type PromptPart,
  promptFieldProblems,
  samePrompt,
} from "@maestro/core/prompt-file";
import { useState } from "react";
import { CATEGORY_NOT_SET_AFTER_EDIT } from "../categories/categories-copy";
import { assignFailure } from "../categories/category-refusals";
import {
  type CategoryAssignment,
  sharedCategory,
  useAssignCategory,
  useCategoriesWhile,
} from "../categories/use-categories";
import {
  useHeldCategoryAdd,
  useSubmitAfterAdd,
} from "../categories/use-held-category-add";
import { EDIT_PROMPT, rereadLabel } from "../ui/control-labels";
import type { NoticeContent } from "../ui/notice";
import {
  type ScreenWrites,
  useWriteAction,
  type WriteResult,
} from "../ui/use-write-action";
import { proposalRow } from "./harness-route";
import { type PasteTarget, readPastedPrompt } from "./pasted-prompt-file";
import { asTyped } from "./prompt-as-typed";
import {
  type EditScreen,
  editPromptNotice,
  longTextNotice,
  NOTHING_CHANGED,
} from "./prompt-copy";
import { promptFieldErrors } from "./prompt-field-errors";
import { useEditPrompt, useReadPrompt } from "./use-harness";

/** The prompt the dialog edits, as the Working Harness gave it. */
export type OpenedPrompt = { name: string; read: PromptFile };

/** An edit that landed in the Harness while its category did not; Close hands it over. */
type Landed = { name: string; written: WriteResult };

const SCREEN_NAME: Record<EditScreen, string> = {
  harness: "Harness",
  prompts: "Prompts",
};

// The screen's half of Edit prompt: the read that opens the dialog, and the
// prompt it opened on. A refused read opens nothing; the screen states it.
export function useEditPromptOpening(onOpened: (opened: OpenedPrompt) => void) {
  const reading = useReadPrompt();
  return {
    /** The prompt a refused read was for, and why; the screen states it. */
    readRefusal:
      reading.isError && reading.variables !== undefined
        ? { name: reading.variables, error: reading.error }
        : null,
    // The dialog opens only once the Working Harness answered.
    start: (prompt: string, onRefused: () => void) =>
      reading.mutate(prompt, {
        onError: onRefused,
        onSuccess: (read) => onOpened({ name: prompt, read }),
      }),
  };
}

// Edit prompt's UI-state: the fields, and whether a submit has judged them.
// It lives only while the dialog stands, so closing forgets it. A change of
// the category alone never writes the Harness: it goes to the assign route
// only.
export function useEditPromptFlow({
  opened,
  screen,
  writes,
  onEdited,
  onClose,
}: {
  opened: OpenedPrompt;
  /** The screen the edit starts on. */
  screen: EditScreen;
  /** Its table screen's writes. */
  writes: ScreenWrites;
  /** Takes the result to the Harness view, where the edited row is. */
  onEdited: (name: string, written: WriteResult) => void;
  onClose: () => void;
}) {
  const [fields, setFields] = useState<PromptFile>(() => asTyped(opened.read));
  // Undefined until the reader picks: the field shows the saved category.
  const [chosen, setChosen] = useState<string | null | undefined>(undefined);
  const [suggested, setSuggested] = useState<string | null>(null);
  const [landed, setLanded] = useState<Landed | null>(null);
  // Which text the one box holds; the dialog opens on the prompt text.
  const [part, setPart] = useState<PromptPart>("text");
  // Errors show from the first submit on, and each clears once its field holds.
  const [submitted, setSubmitted] = useState(false);
  const editing = useEditPrompt();
  // Read once the dialog opens, never by the screen behind it.
  const categories = useCategoriesWhile(true);
  const assigning = useAssignCategory();
  const reread = rereadLabel(SCREEN_NAME[screen]);
  const pickCategory = (next: string | null) => {
    assigning.reset();
    setSuggested(null);
    setChosen(next);
  };
  const categoryAdd = useHeldCategoryAdd(pickCategory);

  const name = opened.name;
  const saved =
    sharedCategory(categories.data?.assignments ?? [], [
      { type: "prompt", name },
    ]) ?? null;
  const category = chosen === undefined ? saved : chosen;
  const categoryChanged = chosen !== undefined && chosen !== saved;
  // Both sides are compared as the text field shows them.
  const fieldsChanged = !samePrompt(asTyped(fields), asTyped(opened.read));

  const assignTo = (prompt: string): CategoryAssignment => ({
    items: [{ type: "prompt", name: prompt }],
    category,
  });

  // After the Harness write: the category follows the name the edit answers with.
  const handOver = (written: WriteResult, edited: string) => {
    const done = () => {
      onEdited(edited, written);
      onClose();
    };
    const renamed = edited !== name;
    if (!categoryChanged && !(renamed && category !== null)) {
      done();
      return;
    }
    assigning.mutate(assignTo(edited), {
      onSuccess: done,
      onError: () => setLanded({ name: edited, written }),
    });
  };

  const write = useWriteAction(editing, {
    report: writes.report,
    action: "edit",
    subject: ({ name: edited }) => ({
      name: edited,
      rows: [proposalRow({ type: "prompt", name: edited })],
    }),
    handOver: (written, { name: edited }) => handOver(written, edited),
    failure: (error) => editPromptNotice(error, { name, screen }),
  });
  // A category change alone: the row stays where it is, and only Prompts shows it.
  const categoryWrite = useWriteAction(assigning, {
    screen: writes,
    action: "setCategory",
    subject: () => ({ name, rows: screen === "prompts" ? [name] : [] }),
    failure: (error) =>
      assignFailure(error, { type: "prompt", count: 1, reread }),
  });

  const edit = (change: Partial<PromptFile>) => {
    editing.reset();
    setFields((current) => ({ ...current, ...change }));
  };
  const draft = { name, ...fields };
  const problems = promptFieldProblems(draft);
  const tooLong = submitted && problems.includes("long-text");
  const failure: NoticeContent | null =
    landed !== null
      ? CATEGORY_NOT_SET_AFTER_EDIT
      : tooLong
        ? longTextNotice(EDIT_PROMPT)
        : (write.failure ?? categoryWrite.failure);
  const changed = fieldsChanged || categoryChanged;
  const afterAdd = useSubmitAfterAdd(categoryAdd, () => {
    if (!fieldsChanged) {
      categoryWrite.run(assignTo(name), { onSuccess: onClose });
      return;
    }
    write.run({ ...draft, read: opened.read });
  });

  return {
    name,
    draft,
    /** Undefined until the categories are read. */
    category: categories.data === undefined ? undefined : category,
    fieldErrors: submitted ? promptFieldErrors(problems) : {},
    failure,
    phase:
      write.phase === "running" || assigning.isPending || afterAdd.waiting
        ? ("running" as const)
        : ("idle" as const),
    /** The edit landed and its category did not: only Close is left. */
    outcome: landed !== null,
    changed,
    unavailable: changed ? null : NOTHING_CHANGED,
    edit,
    paste: (field: PasteTarget, pasted: string): boolean => {
      const read = readPastedPrompt(field, pasted);
      if (read === null) return false;
      edit(read.fields);
      setSuggested(read.category);
      return true;
    },
    suggested,
    part,
    showPart: setPart,
    pickCategory,
    categoryAdd,
    // The box's only field error is the prompt text's: a refusal shows it.
    submit: () => {
      setSubmitted(true);
      if (problems.length > 0) {
        setPart("text");
        return;
      }
      afterAdd.submit();
    },
    close: () => {
      if (landed !== null) onEdited(landed.name, landed.written);
      onClose();
    },
  };
}
