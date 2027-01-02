import type { GitHubPage } from "@maestro/core";
import type { ReactNode, Ref } from "react";
import { cn } from "../ui/cn";
import { CURRENT_ROW } from "../ui/current-row";
import { FOCUS_RING_INSET } from "../ui/focus-ring";
import { GitHubFactLink } from "../ui/github-fact-link";
import type { Copy } from "../ui/phrase";
import { PhraseText } from "../ui/phrase-text";
import { Skeleton } from "../ui/skeleton";

// One row of a Settings section (#995): the name, at most one sentence and its
// detail left, a value or one control right. When narrow, the right side drops under
// the name; in a list it stays on the name's line.

export interface SettingsRowProps {
  name: string;
  /** At most one sentence; a name in it is set apart. */
  description?: Copy;
  descriptionId?: string;
  heldSentence?: "blank" | "skeleton";
  busy?: boolean;
  /** Marks that describe the row, such as a status and a link, under the sentence. */
  detail?: ReactNode;
  /** Truncated, with the whole value on hover. */
  value?: string;
  /** Links the value to its GitHub page. */
  github?: GitHubPage;
  /** False for a plain word, which Geist Mono never sets. */
  machine?: boolean;
  control?: ReactNode;
  /** An id for the name, so the control can take it as its label. */
  nameId?: string;
  /** One item of a section's list. */
  listItem?: boolean;
  /** The row a write just added: marked, and focusable so focus can land on it. */
  selected?: boolean;
  rowRef?: Ref<HTMLLIElement>;
}

export function SettingsRow({
  name,
  nameId,
  description,
  descriptionId,
  heldSentence,
  busy = false,
  detail,
  value,
  github,
  machine = true,
  control,
  listItem = false,
  selected = false,
  rowRef,
}: SettingsRowProps) {
  const className = cn(
    // group/row: a row ⋮ shows on hover and focus.
    "group/row flex items-center gap-x-panel gap-y-inline border-edge border-b px-panel py-cell last:border-b-0",
    listItem ? "flex-nowrap" : "flex-wrap",
    selected && CURRENT_ROW,
    listItem && FOCUS_RING_INSET,
  );
  const content = (
    <>
      <div className="flex min-w-0 grow basis-[220px] flex-col">
        <span
          id={nameId}
          className="wrap-anywhere font-medium font-ui text-gray-12 text-row"
        >
          {name}
        </span>
        {description !== undefined ? (
          <span id={descriptionId} className="font-ui text-gray-11 text-meta">
            <PhraseText copy={description} />
          </span>
        ) : heldSentence !== undefined ? (
          <span className="flex h-4 items-center">
            {heldSentence === "skeleton" ? (
              <Skeleton className="w-60 max-w-full" />
            ) : null}
          </span>
        ) : null}
        {detail === undefined ? null : (
          <div className="mt-tight flex flex-wrap items-center gap-inline font-ui text-row">
            {detail}
          </div>
        )}
      </div>
      {value === undefined ? null : (
        <span
          title={value}
          translate={machine ? "no" : undefined}
          className={cn(
            "min-w-0 truncate text-gray-11",
            machine ? "font-mono text-meta" : "font-ui text-row",
          )}
        >
          <GitHubFactLink page={github} value={value} />
        </span>
      )}
      {control === undefined ? null : (
        <div className="flex flex-none items-center gap-panel">{control}</div>
      )}
    </>
  );
  return listItem ? (
    <li
      ref={rowRef}
      aria-current={selected || undefined}
      aria-busy={busy || undefined}
      tabIndex={selected ? -1 : undefined}
      className={className}
    >
      {content}
    </li>
  ) : (
    <div aria-busy={busy || undefined} className={className}>
      {content}
    </div>
  );
}
