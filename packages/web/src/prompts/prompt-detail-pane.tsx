import type { InventoryPrompt } from "@maestro/core";
import type { PromptPart } from "@maestro/core/prompt-file";
import type { ReactNode } from "react";
import { CATEGORY_FACT } from "../categories/categories-copy";
import type { ProposedDeletionStage } from "../inventory/proposed-deletion";
import { waitingChange } from "../inventory/proposed-deletion-copy";
import { TYPE_WORD } from "../inventory/type-filter";
import { LATEST_RELEASE_FACT, NOT_RELEASED_YET } from "../ui/band-copy";
import { NO_CATEGORY } from "../ui/category-menu-copy";
import { DetailPane, type PaneNotice } from "../ui/detail-pane";
import type { FootItem } from "../ui/foot-actions";
import type { NoticeContent } from "../ui/notice";
import { PromptText } from "./prompt-text";
import { NOT_COPIED, nameNotValidNotice, PATH_FACT } from "./prompts-copy";

// Facts, the description, the findings, then the text to copy. Copy prompt
// leads the ⋮ order, so it is the pane's primary.
export function PromptDetailPane({
  prompt,
  proposedDeletion,
  latestRelease,
  copyRefused,
  readRefusal,
  onCopy,
  footItems,
  footMenu,
  category,
  position,
  onPage,
  initialFocus,
  onClose,
  getTriggerElement,
}: {
  prompt: InventoryPrompt;
  proposedDeletion: ProposedDeletionStage | null;
  /** The Harness's latest release: null where none exists, undefined until read. */
  latestRelease: string | null | undefined;
  /** The part the browser refused on this prompt's last copy; null for none. */
  copyRefused: PromptPart | null;
  /** Why the last Edit prompt of this prompt opened no dialog. */
  readRefusal: NoticeContent | null;
  onCopy: (part: PromptPart) => void;
  /** The row's ⋮ items, Copy prompt first. */
  footItems: readonly FootItem[];
  /** A menu a foot item opened, such as Set category's. */
  footMenu: ReactNode;
  /** The prompt's category, null for none; undefined while the categories are unread. */
  category: string | null | undefined;
  position?: { index: number; count: number } | null;
  onPage?: (step: -1 | 1) => void;
  initialFocus?: string | null;
  onClose: () => void;
  getTriggerElement: (name: string) => HTMLElement | null;
}) {
  const notices: PaneNotice[] = [
    ...(prompt.nameValid
      ? []
      : [
          {
            content: { level: "warning", ...nameNotValidNotice(prompt.name) },
            trigger: "load",
          } satisfies PaneNotice,
        ]),
    ...(copyRefused !== null
      ? [
          {
            content: { level: "error", ...NOT_COPIED[copyRefused] },
            trigger: "user-action",
          } satisfies PaneNotice,
        ]
      : []),
    ...(readRefusal === null
      ? []
      : [
          { content: readRefusal, trigger: "user-action" } satisfies PaneNotice,
        ]),
  ];
  const waiting = waitingChange(prompt, proposedDeletion);
  return (
    <DetailPane
      title={prompt.name}
      activeKey={prompt.name}
      position={position}
      onPage={onPage}
      initialFocus={initialFocus}
      onClose={onClose}
      getTriggerElement={getTriggerElement}
      facts={[
        { label: "Type", value: TYPE_WORD[prompt.type] },
        ...(waiting?.facts ?? []),
        latestRelease === undefined
          ? null
          : {
              label: LATEST_RELEASE_FACT,
              value: latestRelease ?? NOT_RELEASED_YET,
              machine: latestRelease !== null,
            },
        {
          label: PATH_FACT,
          value: prompt.path,
          machine: true,
          fullValue: prompt.path,
        },
        category === undefined
          ? null
          : { label: CATEGORY_FACT, value: category ?? NO_CATEGORY },
      ]}
      paragraph={[
        ...(waiting === null ? [] : [waiting.line]),
        ...(prompt.description === "" ? [] : [prompt.description]),
      ]}
      clampParagraph
      notices={notices}
      subList={<PromptText key={prompt.name} prompt={prompt} onCopy={onCopy} />}
      foot={footItems}
      footMenu={footMenu}
      leadsWithNextStep
    />
  );
}
