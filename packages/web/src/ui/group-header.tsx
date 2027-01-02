import { ChevronDown, ChevronRight } from "lucide-react";
import type { ReactNode } from "react";
import { CountedLabel } from "./counted-label";
import { FocusableText } from "./fact-list";
import { Icon } from "./icon";
import type { Copy } from "./phrase";
import { Tooltip } from "./tooltip";

// Never a stop for the grid's cursor.
export function GroupHeader({
  label,
  count,
  tooltip = null,
  meta,
  columnCount,
  collapsed,
  onToggle,
  check,
}: {
  label: string;
  /** Left out where the group holds no rows, so a zero never reads as unread. */
  count?: number;
  tooltip?: Copy | null;
  meta?: ReactNode;
  /** Every column of the table, so the header spans the row. */
  columnCount: number;
  /** Undefined where the group has no rows to fold. */
  collapsed?: boolean;
  onToggle?: () => void;
  /** The checkbox column's cell: a box that picks the group's rows, or null for an empty one; none: no such column. */
  check?: ReactNode;
}) {
  const Chevron = collapsed ? ChevronRight : ChevronDown;
  const name = <CountedLabel label={label} count={count ?? null} />;
  return (
    <tr className="h-row border-divider border-b bg-gray-2">
      {check === undefined ? null : (
        <HeaderCell className="px-inline">{check}</HeaderCell>
      )}
      <HeaderCell
        colSpan={check === undefined ? columnCount : columnCount - 1}
        className="px-inline text-gray-11 text-meta"
      >
        <span className="flex min-w-0 items-center gap-inline">
          {collapsed === undefined ? null : (
            // Out of the Tab order like a row's ⋮: the grid is one Tab stop.
            <button
              type="button"
              tabIndex={-1}
              aria-expanded={!collapsed}
              aria-label={`${collapsed ? "Expand" : "Collapse"} ${label}`}
              onClick={onToggle}
              // 24×24, the pointer floor (WCAG 2.2 SC 2.5.8).
              className="-ml-tight inline-flex size-6 flex-none cursor-pointer items-center justify-center rounded-control text-gray-11 hover:bg-gray-4 hover:text-gray-12"
            >
              <Icon of={Chevron} />
            </button>
          )}
          {tooltip === null ? (
            <span className="flex-none">{name}</span>
          ) : (
            <Tooltip detail={tooltip}>
              <FocusableText className="flex-none leading-6">
                {name}
              </FocusableText>
            </Tooltip>
          )}
          {meta ? (
            <span className="ml-auto min-w-0 truncate">{meta}</span>
          ) : null}
        </span>
      </HeaderCell>
    </tr>
  );
}

function HeaderCell(props: React.TdHTMLAttributes<HTMLTableCellElement>) {
  return (
    // biome-ignore lint/a11y/noNoninteractiveElementToInteractiveRole: a cell of a role="grid" table is a gridcell (WAI-ARIA grid pattern)
    // biome-ignore lint/a11y/useFocusableInteractive: the grid holds focus; a group header is never its active row
    <td role="gridcell" {...props} />
  );
}
