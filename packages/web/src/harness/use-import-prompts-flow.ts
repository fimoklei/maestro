import type { PromptImportOutcome } from "@maestro/core";
import {
  draftPrompt,
  type PromptDraft,
  promptCategory,
  promptDraftProblems,
} from "@maestro/core/prompt-file";
import { useState } from "react";
import { useSubmitAfterAdd } from "../categories/use-held-category-add";
import type { ReportGroup } from "../ui/report";
import {
  type ScreenWrites,
  useWriteAction,
  type WriteResult,
} from "../ui/use-write-action";
import { proposalRow } from "./harness-route";
import type { ImportRow } from "./import-checklist-groups";
import {
  importPromptsConfirm,
  importPromptsNotice,
  type PromptFileRefusal,
  type PromptSource,
} from "./import-prompts-copy";
import { longTextNotice } from "./prompt-copy";
import { useImportPromptChecks, useImportPrompts } from "./use-harness";
import { useImportChecklist } from "./use-import-checklist";
import { usePastedPrompt } from "./use-pasted-prompt";

/**
 * One chosen file: its fields, or null where it is not UTF-8 text. The label
 * is the prompt name, or the file name where none survives.
 */
type ChosenPrompt = { key: string; label: string; draft: PromptDraft | null };

const utf8 = new TextDecoder("utf-8", { fatal: true });

// The text stays as the file holds it, as the single import keeps it.
async function readChosen(file: File, index: number): Promise<ChosenPrompt> {
  const name = draftPrompt("", file.name).name;
  const label = name === "" ? file.name : name;
  try {
    const raw = utf8.decode(await file.arrayBuffer());
    return { key: String(index), label, draft: draftPrompt(raw, file.name) };
  } catch {
    return { key: String(index), label, draft: null };
  }
}

export type ImportPromptsFlow = ReturnType<typeof useImportPromptsFlow>;

/** What the import did, with the categories it could not save. */
type PromptsImportReport = {
  outcomes: readonly PromptImportOutcome[];
  unsavedCategories: readonly ReportGroup[];
};

/** The pasted prompt's one row. */
const PASTED_KEY = "pasted";

// Import prompts' UI-state: the source, the chosen files or the pasted
// prompt, which rows are checked, and the run. It lives only while the
// dialog stands, so closing forgets it.
export function useImportPromptsFlow({
  writes,
  onImported,
  onClose,
}: {
  writes: ScreenWrites;
  onImported: (name: string, written: WriteResult) => void;
  onClose: () => void;
}) {
  const [source, setSource] = useState<PromptSource>("paste");
  const [chosen, setChosen] = useState<readonly ChosenPrompt[] | null>(null);
  const pasted = usePastedPrompt();
  // A new object each time Paste text opens, so its checks start afresh.
  const [pasteRun, setPasteRun] = useState(() => ({}));
  const importPrompts = useImportPrompts();
  // Set once the landed rows' categories are saved too.
  const [report, setReport] = useState<PromptsImportReport | null>(null);
  const [savingCategories, setSavingCategories] = useState(false);
  const clearRun = () => {
    importPrompts.reset();
    setReport(null);
  };

  // The single import's field rules, first broken rule only, in field order.
  const judged = (chosen ?? []).map((file) => ({
    file,
    problem:
      file.draft === null
        ? ("not-text" as const)
        : (promptDraftProblems(file.draft)[0] ?? null),
  }));
  const names =
    source === "paste"
      ? pasted.checkedName === null
        ? []
        : [pasted.checkedName]
      : [
          ...new Set(
            judged.flatMap(({ file, problem }) =>
              problem === null && file.draft !== null ? [file.draft.name] : [],
            ),
          ),
        ];
  // A check not yet answered, or failed, reads as free: the import judges
  // the name again.
  const checks = useImportPromptChecks(names);
  const taken = new Set(
    names.filter((_, index) => checks[index]?.data?.mode === "update"),
  );
  const seen = new Set<string>();
  const fileRows: ImportRow<PromptFileRefusal>[] = judged.map(
    ({ file, problem }) => {
      let refusal: PromptFileRefusal | null = problem;
      const name = file.draft?.name ?? "";
      if (refusal === null && seen.has(name)) refusal = "same-name";
      if (refusal === null) seen.add(name);
      return {
        key: file.key,
        name: file.label,
        refusal,
        held: refusal === null && taken.has(name),
        ownChange: false,
        fileCategory:
          file.draft === null ? null : promptCategory(file.draft.frontmatter),
      };
    },
  );
  // The fields judge a pasted prompt on submit, so its row is never refused.
  const pastedRow: ImportRow<PromptFileRefusal> = {
    key: PASTED_KEY,
    name: pasted.draft.name,
    refusal: null,
    held: taken.has(pasted.draft.name),
    ownChange: false,
    fileCategory: promptCategory(pasted.draft.frontmatter),
  };
  const { categoryField, ...checklist } = useImportChecklist(
    source === "paste" ? pasteRun : chosen,
    source === "paste" ? [pastedRow] : chosen === null ? null : fileRows,
    "prompt",
  );
  const draftOf = (key: string) =>
    source === "paste"
      ? pasted.draft
      : chosen?.find((file) => file.key === key)?.draft;
  const toSend = checklist.picked.flatMap(({ key, replace }) => {
    const draft = draftOf(key);
    return draft ? [{ key, draft: { ...draft, replace } }] : [];
  });

  const pastedLanded = (outcomes: readonly PromptImportOutcome[]) =>
    source === "paste" && outcomes.every((outcome) => outcome.imported);

  const saveCategories = (
    outcomes: readonly PromptImportOutcome[],
    then: (unsaved: readonly ReportGroup[]) => void,
  ) => {
    setSavingCategories(true);
    void checklist
      .saveCategories(
        outcomes.flatMap((outcome) => {
          const sent = toSend.find(({ draft }) => draft.name === outcome.name);
          return outcome.imported && sent !== undefined
            ? [{ key: sent.key, name: outcome.name }]
            : [];
        }),
      )
      .then((unsavedCategories) => {
        setSavingCategories(false);
        then(unsavedCategories);
      });
  };

  const importWrite = useWriteAction(importPrompts, {
    report: writes.report,
    action: "import",
    subject: ({ outcomes }) => {
      const [landed] = outcomes;
      if (!pastedLanded(outcomes) || landed === undefined) return null;
      return {
        name: landed.name,
        rows: [proposalRow({ type: "prompt", name: landed.name })],
      };
    },
    handOver: (written, { outcomes }) =>
      saveCategories(outcomes, (unsavedCategories) => {
        if (unsavedCategories.length > 0) {
          setReport({ outcomes, unsavedCategories });
          return;
        }
        const [landed] = outcomes;
        if (landed !== undefined) onImported(landed.name, written);
        onClose();
      }),
    failure: importPromptsNotice,
  });

  const submit = () => {
    if (source === "paste" && !pasted.judge()) return;
    if (toSend.length === 0) return;
    importWrite.run(
      toSend.map(({ draft }) => draft),
      {
        onSuccess: ({ outcomes }) => {
          if (pastedLanded(outcomes)) return;
          saveCategories(outcomes, (unsavedCategories) =>
            setReport({ outcomes, unsavedCategories }),
          );
        },
      },
    );
  };
  const afterAdd = useSubmitAfterAdd(checklist.categoryAdd, submit);
  const toggle = (key: string) => {
    clearRun();
    checklist.toggle(key);
  };

  return {
    source,
    // One import never mixes sources: a switch clears the list.
    switchSource: (next: PromptSource) => {
      if (next === source) return;
      clearRun();
      setChosen(null);
      pasted.clear();
      setPasteRun({});
      setSource(next);
    },
    checklist: { ...checklist, toggle },
    pasted: {
      draft: pasted.draft,
      fieldErrors: pasted.fieldErrors,
      part: pasted.part,
      showPart: pasted.showPart,
      changed: pasted.changed,
      leaveName: pasted.leaveName,
      paste: pasted.paste,
      edit: (change: Partial<PromptDraft>) => {
        clearRun();
        pasted.edit(change);
      },
      category: categoryField(PASTED_KEY),
      replace:
        source === "paste" && pastedRow.held
          ? {
              checked: checklist.checked.has(PASTED_KEY),
              onToggle: () => toggle(PASTED_KEY),
            }
          : null,
      // Over 100 KB is stated once, as the notice above the fields, and only
      // while the pasted row is checked: unchecked, it is not imported.
      failure:
        pasted.tooLong && toSend.length > 0
          ? longTextNotice(importPromptsConfirm(1))
          : null,
    },
    running:
      importWrite.phase === "running" || savingCategories || afterAdd.waiting,
    report,
    failure: importWrite.failure,
    // A new pick replaces the list the last one gave.
    chooseFiles: async (files: readonly File[]) => {
      const read = await Promise.all(files.map(readChosen));
      clearRun();
      setChosen(read);
    },
    submit: afterAdd.submit,
    close: onClose,
  };
}
