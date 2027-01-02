import { RefreshCw } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import {
  ADD_CATEGORY,
  CATEGORIES_READ_FAILED,
  CATEGORIES_SENTENCE,
  MANAGE_CATEGORIES,
  NO_CATEGORIES,
  NO_CATEGORIES_OR_COPY,
  NO_CATEGORIES_SENTENCE,
  REREAD_CATEGORIES,
} from "../categories/categories-copy";
import { CategoryCountLinks } from "../categories/category-count-links";
import { categoryNotice } from "../categories/category-refusals";
import {
  useCategories,
  useCategoriesProposal,
  useHarnessCategories,
} from "../categories/use-categories";
import { EmptyState } from "../ui/empty-state";
import { placeFocus } from "../ui/focus-origin";
import { GatedButton } from "../ui/gated-button";
import { Icon } from "../ui/icon";
import { IconButton } from "../ui/icon-button";
import { Notice } from "../ui/notice";
import { RowMenu } from "../ui/row-menu";
import { rowActionsLabel } from "../ui/row-menu-copy";
import { ScreenFocusContext } from "../ui/screen-focus";
import { ScreenStatusRegion, useScreenStatus } from "../ui/screen-status";
import { AddCategoryAction } from "./add-category-action";
import { CopyHarnessCategoriesAction } from "./copy-harness-categories-action";
import { HarnessCategoriesSection } from "./harness-categories-section";
import { PullRequestRow } from "./pull-request-row";
import { CATEGORIES_PAGE } from "./settings-pages";
import { SettingsPanel } from "./settings-panel";
import { SettingsRow } from "./settings-row";
import { SettingsSection } from "./settings-section";
import { useCategoryEdits } from "./use-category-edits";

const SCREEN = CATEGORIES_PAGE.label;

// Settings › Categories (#1719): the operator's own list for the connected
// Harness, alphabetical, each with its counts.
export function CategoriesPage() {
  const categories = useCategories();
  const harnessCategories = useHarnessCategories();
  const proposal = useCategoriesProposal();
  const [adding, setAdding] = useState(false);
  const [copying, setCopying] = useState(false);
  const [selected, setSelected] = useState<string | null>(null);
  const selectedRef = useRef<HTMLLIElement>(null);
  const pageRef = useRef<HTMLDivElement>(null);
  const rereadRef = useRef<HTMLButtonElement>(null);

  // The notice names Re-read Categories rather than carrying it, as the
  // control sits beside Add category.
  const readNotice = categoryNotice(categories.error, () => ({
    level: "error",
    ...CATEGORIES_READ_FAILED,
  }));
  const status = useScreenStatus({
    name: SCREEN,
    reading: categories.isFetching,
    notice: readNotice,
    table: null,
  });

  // After an add, focus lands on the new row: a frame later, once the closing
  // dialog has handed focus back.
  useEffect(() => {
    if (selected === null) return;
    const frame = requestAnimationFrame(() => placeFocus(selectedRef.current));
    return () => cancelAnimationFrame(frame);
  }, [selected]);

  const edits = useCategoryEdits({
    list: categories.data,
    report: status.report,
    onRenamed: setSelected,
  });

  // A delete takes its row and the ⋮ that opened it: focus goes to the row
  // now in its place, else to Re-read Categories.
  const deletedAt = useRef(0);
  const refocus = () => {
    const menus =
      pageRef.current?.querySelectorAll<HTMLElement>(
        "li button[aria-haspopup]",
      ) ?? [];
    const stood = menus[deletedAt.current] ?? menus[menus.length - 1];
    placeFocus(stood ?? rereadRef.current);
  };

  const list = categories.data?.categories ?? [];
  const emptyState = categories.isSuccess ? (
    <EmptyState
      title={NO_CATEGORIES}
      description={
        harnessCategories.data?.kind === "listed"
          ? NO_CATEGORIES_OR_COPY
          : NO_CATEGORIES_SENTENCE
      }
      headingLevel={3}
    />
  ) : undefined;
  const rereadingUnread = proposal.isPending && proposal.isFetchedAfterMount;

  return (
    <ScreenFocusContext.Provider value={refocus}>
      <SettingsPanel
        title={SCREEN}
        action={
          <>
            <IconButton
              ref={rereadRef}
              label={REREAD_CATEGORIES}
              busy={categories.isFetching}
              onClick={() => {
                status.press();
                void categories.refetch();
                void harnessCategories.refetch();
                void proposal.refetch();
              }}
            >
              <Icon of={RefreshCw} />
            </IconButton>
            <GatedButton
              label={ADD_CATEGORY}
              unavailable={
                categories.isSuccess ? null : (readNotice?.label ?? null)
              }
              onClick={() => setAdding(true)}
            />
          </>
        }
      >
        <div ref={pageRef} className="contents">
          <ScreenStatusRegion status={status} />
          {/* Mounted before a failure is, so it is announced (#465). */}
          <Notice trigger={status.readTrigger} notice={readNotice} />
          <SettingsSection
            title={MANAGE_CATEGORIES}
            description={CATEGORIES_SENTENCE}
            list={list.length > 0}
            listLabel={SCREEN}
            busy={categories.isFetching}
          >
            {list.length === 0
              ? emptyState
              : list.map((category, index) => (
                  <SettingsRow
                    key={category.name}
                    name={category.name}
                    listItem
                    selected={category.name === selected}
                    rowRef={
                      category.name === selected ? selectedRef : undefined
                    }
                    control={
                      <>
                        <CategoryCountLinks
                          name={category.name}
                          skills={category.skills}
                          prompts={category.prompts}
                        />
                        <RowMenu
                          label={rowActionsLabel(category.name)}
                          tabStop
                          busy={false}
                          items={edits.items(category).map((item) => ({
                            ...item,
                            onSelect: () => {
                              deletedAt.current = index;
                              item.onSelect?.();
                            },
                          }))}
                        />
                      </>
                    }
                  />
                ))}
          </SettingsSection>
          <HarnessCategoriesSection
            harness={harnessCategories.data}
            onCopy={() => setCopying(true)}
          >
            <PullRequestRow
              row={
                proposal.isError || rereadingUnread
                  ? { state: "unread" }
                  : (proposal.data ?? {
                      state: "reading",
                      listEmpty: categories.isSuccess && list.length === 0,
                    })
              }
              report={status.report}
            />
          </HarnessCategoriesSection>
          {copying ? (
            <CopyHarnessCategoriesAction
              report={status.report}
              onClose={() => setCopying(false)}
            />
          ) : null}
          {adding ? (
            <AddCategoryAction
              list={categories.data}
              report={status.report}
              onAdded={setSelected}
              onClose={() => setAdding(false)}
            />
          ) : null}
          {edits.dialog}
        </div>
      </SettingsPanel>
    </ScreenFocusContext.Provider>
  );
}
