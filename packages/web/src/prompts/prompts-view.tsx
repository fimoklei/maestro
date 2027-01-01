import type {
  CategoryList,
  InventoryPrompt,
  WaitingChange,
} from "@maestro/core";
import type { PromptPart } from "@maestro/core/prompt-file";
import { useMutation } from "@tanstack/react-query";
import { Table2, Tag } from "lucide-react";
import { useMemo, useRef, useState } from "react";
import { categoryView } from "../categories/category-view";
import { SetCategoryBarAction } from "../categories/set-category-bar-action";
import { usePaneCategory } from "../categories/use-pane-category";
import { EditPromptAction } from "../harness/edit-prompt-action";
import { promptReadNotice } from "../harness/prompt-copy";
import {
  type OpenedPrompt,
  useEditPromptOpening,
} from "../harness/use-edit-prompt-flow";
import {
  type CloneReading,
  deleteItem,
  inClone,
} from "../inventory/clone-reading";
import { inventoryIconFor } from "../inventory/inventory-views";
import { PaneDeletion } from "../inventory/pane-deletion";
import { deletionWaits } from "../inventory/waiting-change-copy";
import type { HarnessFacts } from "../skills/skills-band";
import {
  ORIGIN_FACT,
  ofTotal,
  originName,
  RELEASE_FACT,
  releaseFactValue,
  UNKNOWN_FACT_VALUE,
} from "../ui/band-copy";
import {
  hiddenStagedCount,
  setStagedMany,
  toggleStaged,
} from "../ui/bulk-selection";
import type { ActionKey } from "../ui/busy-copy";
import { Button } from "../ui/button";
import {
  COPY_EXAMPLE,
  COPY_PROMPT,
  DELETE_PROMPT,
  EDIT_PROMPT,
  OPEN_HARNESS,
  rereadLabel,
  SET_CATEGORY,
} from "../ui/control-labels";
import { type Reading, readFreshness, useFreshnessLine } from "../ui/freshness";
import { GitHubMark } from "../ui/github-mark-link";
import { Icon } from "../ui/icon";
import { answering, type NoticeContent } from "../ui/notice";
import { named, phrase } from "../ui/phrase";
import { searchRows, shownRows } from "../ui/search-rows";
import { SelectionBar } from "../ui/selection-bar";
import { TableScreen } from "../ui/table-screen";
import { type ReadFailure, useTableScreen } from "../ui/use-table-screen";
import { useViewOptions } from "../ui/use-view-options";
import { useWriteAction, type WriteResult } from "../ui/use-write-action";
import { PromptDetailPane } from "./prompt-detail-pane";
import {
  DISPLAY_OPTIONS,
  type PromptItem,
  type PromptRow,
  promptsColumns,
  type RowAction,
} from "./prompts-columns";
import {
  NO_FILTER_MATCH,
  NO_RELEASED_PROMPTS,
  NO_SEARCH_MATCH,
  NOT_COPIED,
  PROMPTS_FACT,
  promptsFactValue,
  SEARCH_LABEL,
  SELECT_ALL_PROMPTS,
  SELECT_PROMPTS,
  selectPromptLabel,
} from "./prompts-copy";

// The default branch no longer holds the file under this name.
const leavesDefaultBranch = ({ pendingRelease }: InventoryPrompt) =>
  pendingRelease?.change === "deletion" || pendingRelease?.change === "rename";

// What one copy takes: the prompt and the part of it to copy.
type Copying = { prompt: InventoryPrompt; part: PromptPart };

const COPY_ACTION: Record<PromptPart, ActionKey> = {
  text: "copy",
  example: "copyExample",
};

type PromptPress = "copy" | "edit";

// Step 1 of Delete prompt, offered only once the clone's read holds the file.
type Deletion = { path: string; localOnly: boolean };

const deletionOf = (clone: CloneReading, name: string): Deletion | null => {
  const file = inClone(clone, name);
  return file === null ? null : { path: file.path, localOnly: file.localOnly };
};

// Presentational; the container supplies the reads (#1598).
export function PromptsView({
  prompts,
  harness,
  reads,
  failure,
  reading,
  onReread,
  onOpenHarness,
  clone,
  localDeletions,
  waiting,
  onDeleted,
  onEdited,
  assignments,
  categoryNames,
}: {
  /** Undefined until the Inventory has been read once. */
  prompts: InventoryPrompt[] | undefined;
  /** Each item's category; undefined while unread, which leaves Set category and the selection out. */
  assignments: CategoryList["assignments"] | undefined;
  /** The category list's names in order; undefined while unread. */
  categoryNames: readonly string[] | undefined;
  /** The connected Harness: undefined until read, null where its read failed. */
  harness: HarnessFacts | null | undefined;
  /** Every reading the prompts rest on. */
  reads: readonly Reading[];
  /** A failed read; the previous rows stay under it. */
  failure: ReadFailure | null;
  /** A read is running, shown or not. */
  reading: boolean;
  onReread: () => void;
  // Supplied by the container, so this component stays routerless and storyable.
  onOpenHarness?: () => void;
  /** Gates Delete prompt on each row. */
  clone: CloneReading;
  /** Prompts the Harness holds a deletion of, which Restore prompt undoes. */
  localDeletions: ReadonlySet<string>;
  waiting: ReadonlyMap<string, WaitingChange>;
  /** Step 1 of a deletion landed; the next step is on the Harness view. */
  onDeleted: (prompt: string, written: WriteResult) => void;
  /** An edit landed in the Working Harness; its row is on the Harness view. */
  onEdited: (prompt: string, written: WriteResult) => void;
}) {
  const screen = useTableScreen({
    name: PROMPTS_FACT,
    reading,
    settled: prompts !== undefined,
    failure,
    readFailed: failure !== null,
    summary: null,
    onReread,
  });
  const [query, setQuery] = useState("");
  const [deletion, setDeletion] = useState<Deletion | null>(null);
  const category = usePaneCategory({
    type: "prompt",
    assignments,
    reread: rereadLabel(screen.name),
  });
  // Apart from the open row, so inspecting and selecting never toggle each other.
  const [selected, setSelected] = useState<ReadonlySet<string>>(new Set());
  // Opening a row any other way drops a menu item's dialog.
  const state = {
    ...screen,
    open: (name: string | null) => {
      setDeletion(null);
      category.setOpen(false);
      screen.open(name);
    },
  };
  const [lastPress, setLastPress] = useState<PromptPress | null>(null);
  // One copy action for either part, so a refusal never loses which part
  // failed. Without a clipboard (no secure context, no permission) it rejects.
  const copying = useMutation({
    mutationFn: ({ prompt, part }: Copying) =>
      navigator.clipboard.writeText(prompt[part]),
  });
  const copyWrite = useWriteAction(copying, {
    screen,
    action: ({ part }) => COPY_ACTION[part],
    // The copy lands on the clipboard, not in a row.
    subject: (_done, { prompt }) => ({
      name: phrase`${named(prompt.name)}`,
      rows: [],
    }),
    failure: () =>
      copying.variables === undefined
        ? null
        : { level: "error" as const, ...NOT_COPIED[copying.variables.part] },
  });
  const [opened, setOpened] = useState<OpenedPrompt | null>(null);
  const editing = useEditPromptOpening(setOpened);
  // A read that found nothing opens no dialog; the row's pane says why.
  const edit = (name: string) => {
    setLastPress("edit");
    editing.start(name, () => {
      setLastPress("edit");
      state.open(name);
    });
  };
  const copy = (prompt: InventoryPrompt, part: PromptPart) => {
    setLastPress("copy");
    copyWrite.run(
      { prompt, part },
      {
        opensOnRefusal: prompt.name,
        onError: () => setLastPress("copy"),
      },
    );
  };
  const readRefusal = editing.readRefusal;
  const refusals: Record<
    PromptPress,
    { name: string; notice: NoticeContent | null } | null
  > = {
    copy:
      copying.variables === undefined
        ? null
        : { name: copying.variables.prompt.name, notice: copyWrite.failure },
    edit:
      readRefusal === null
        ? null
        : {
            name: readRefusal.name,
            notice: answering(
              promptReadNotice(readRefusal.error, {
                name: readRefusal.name,
                origin: harness?.origin ?? null,
                localDeletion: localDeletions.has(readRefusal.name),
              }),
              readRefusal.error,
            ),
          },
  };
  const refusal = lastPress === null ? null : refusals[lastPress];
  const run: Record<RowAction, (prompt: InventoryPrompt) => void> = {
    copy: (prompt) => copy(prompt, "text"),
    copyExample: (prompt) => copy(prompt, "example"),
    edit: (prompt) => edit(prompt.name),
    category: (prompt) => {
      setLastPress(null);
      screen.open(prompt.name);
      setDeletion(null);
      category.setOpen(true);
    },
    delete: (prompt) => {
      setLastPress(null);
      screen.open(prompt.name);
      category.setOpen(false);
      setDeletion(deletionOf(clone, prompt.name));
    },
  };
  // Columns built once: rebuilt cells would drop the focus ⋮ gets back.
  const act = (prompt: InventoryPrompt, action: RowAction) =>
    run[action](prompt);
  const actRef = useRef(act);
  actRef.current = act;

  const freshness = readFreshness(reads);
  // A hover card dates the reading it states.
  const readAge = useFreshnessLine(freshness);
  const all = prompts ?? [];
  const rows: PromptRow[] = all.map((prompt) => {
    // The pane's name warning or Pending release fact says what comes first.
    const editable =
      prompt.nameValid &&
      !leavesDefaultBranch(prompt) &&
      !deletionWaits(waiting.get(prompt.name));
    const copyExampleItem: PromptItem = {
      action: "copyExample",
      label: COPY_EXAMPLE,
    };
    const copyItems: PromptItem[] = [
      { action: "copy", label: COPY_PROMPT },
      ...(prompt.example === "" ? [] : [copyExampleItem]),
    ];
    const editItem: PromptItem = { action: "edit", label: EDIT_PROMPT };
    const categoryItems: PromptItem[] = category.offered
      ? [{ action: "category", label: SET_CATEGORY }]
      : [];
    // Every write refuses a bad name: the pane's warning says to rename it.
    const deleteItems: PromptItem[] = prompt.nameValid
      ? deleteItem(clone, prompt.name, DELETE_PROMPT)
      : [];
    return {
      ...prompt,
      category: category.categoryOf(prompt.name),
      menu: [
        ...copyItems,
        ...(editable ? [editItem] : []),
        ...categoryItems,
        ...deleteItems,
      ],
      foot: [
        ...copyItems,
        { ...editItem, disabled: !editable },
        ...categoryItems,
        ...deleteItems,
      ],
      readAge,
    };
  });

  const view = useViewOptions(rows, {
    ...categoryView({
      names: categoryNames,
      of: (row) => row.category,
      rows,
    }),
    status: null,
    columns: DISPLAY_OPTIONS,
  });

  const columns = useMemo(
    () =>
      promptsColumns({
        onAction: (row, action) => actRef.current(row, action),
      }),
    [],
  );

  const search = searchRows(rows, query);
  const shownNames = shownRows(rows, search, (row) => view.shown(row)).map(
    (row) => row.name,
  );
  const shownCount = shownNames.length;
  const reread = rereadLabel(screen.name);

  return (
    <>
      <TableScreen
        state={state}
        band={{
          facts: [
            ...(harness === undefined
              ? []
              : [
                  {
                    label: ORIGIN_FACT,
                    icon: <GitHubMark />,
                    value:
                      harness === null
                        ? UNKNOWN_FACT_VALUE
                        : originName(harness.origin),
                    github: harness?.github,
                    machine: harness !== null,
                    rank: 1 as const,
                  },
                  {
                    label: RELEASE_FACT,
                    icon: <Icon of={Tag} />,
                    ...releaseFactValue(harness?.latestRelease ?? null),
                    rank: 2 as const,
                  },
                ]),
            ...(prompts === undefined
              ? []
              : [
                  {
                    label: PROMPTS_FACT,
                    icon: inventoryIconFor("prompt"),
                    value: promptsFactValue(shownCount, all.length),
                    widest: ofTotal(all.length, all.length),
                    machine: false,
                    rank: 3 as const,
                  },
                ]),
          ],
          summary: { freshness, counts: null },
          search: {
            label: SEARCH_LABEL,
            value: query,
            onChange: setQuery,
          },
          writing: false,
        }}
        rereading={screen.reading}
        firstReadRows={12}
        rows={rows}
        columns={columns}
        rowId={(row) => row.name}
        search={search}
        view={view}
        noMatch={view.filterCount > 0 ? NO_FILTER_MATCH : NO_SEARCH_MATCH}
        empty={{
          ...NO_RELEASED_PROMPTS,
          icon: <Icon of={Table2} />,
          action:
            onOpenHarness === undefined ? undefined : (
              <Button variant="quiet" onClick={onOpenHarness}>
                {OPEN_HARNESS}
              </Button>
            ),
        }}
        selection={
          assignments === undefined
            ? undefined
            : {
                label: SELECT_PROMPTS,
                allLabel: SELECT_ALL_PROMPTS,
                rowLabel: (row) => selectPromptLabel(row.name),
                selected,
                onToggle: (row) =>
                  setSelected((current) => toggleStaged(current, row.name)),
                onSetSelected: (many, select) =>
                  setSelected((current) =>
                    setStagedMany(
                      current,
                      many.map((row) => row.name),
                      select,
                    ),
                  ),
              }
        }
        // Rises with the first choice and leaves with the last.
        selectionBar={
          assignments !== undefined && selected.size > 0 ? (
            <SelectionBar
              count={selected.size}
              hiddenCount={hiddenStagedCount(selected, shownNames)}
              onClear={() => setSelected(new Set())}
            >
              <SetCategoryBarAction
                type="prompt"
                names={[...selected]}
                reread={reread}
                onSelectionSpent={() => setSelected(new Set())}
              />
            </SelectionBar>
          ) : null
        }
        pane={(row, frame) => (
          <>
            <PromptDetailPane
              prompt={row}
              waiting={waiting.get(row.name) ?? null}
              latestRelease={harness?.latestRelease}
              refusal={refusal?.name === row.name ? refusal.notice : null}
              onCopy={(part) => copy(row, part)}
              category={row.category}
              footItems={row.foot.map(({ action, ...item }) =>
                action === "category"
                  ? {
                      ...category.footItem(item.label),
                      onSelect: () => {
                        setLastPress(null);
                        category.setOpen(!category.open);
                      },
                    }
                  : {
                      ...item,
                      ...(action === "edit" ? { edit: true } : {}),
                      onSelect: () => run[action](row),
                    },
              )}
              footMenu={category.footMenu(row.name)}
              {...frame}
              // A dialog or menu the row's ⋮ opened holds focus itself.
              initialFocus={
                deletion === null && !category.open ? undefined : null
              }
            />
            {deletion === null ? null : (
              <PaneDeletion
                // Keyed by prompt: a refusal from the previous prompt can never
                // carry over to the next one.
                key={row.name}
                target={{ type: "prompt", name: row.name, ...deletion }}
                screen="prompts"
                onClose={() => setDeletion(null)}
                onDeleted={(written) => onDeleted(row.name, written)}
              />
            )}
          </>
        )}
      />
      {opened === null ? null : (
        <EditPromptAction
          key={opened.name}
          opened={opened}
          screen="prompts"
          writes={screen}
          onEdited={onEdited}
          onClose={() => setOpened(null)}
        />
      )}
    </>
  );
}
