import * as DropdownMenu from "@radix-ui/react-dropdown-menu";
import { Fragment, type ReactNode, useId, useRef } from "react";
import { cn } from "./cn";
import { HOVER_TRANSITION } from "./hover-transition";
import { motionMark } from "./motion";
import type { RowMenuControl } from "./row-menu-control";
import { SignalDot } from "./signal-dot";

export interface ActionsMenuItem {
  label: string;
  onSelect?: () => void;
  href?: string;
  disabled?: boolean;
  /** Drops or deletes something: red, last, behind its own divider (#1009). */
  danger?: boolean;
  /** Moves focus on itself, such as into a pane; else focus returns to the trigger. */
  movesFocus?: boolean;
  /** A dot after the label; its text is the item's description. */
  signal?: string;
}

export const orderedItems = <T extends ActionsMenuItem>(
  items: readonly T[],
): readonly T[] => [
  ...items.filter((item) => !item.danger),
  ...items.filter((item) => item.danger),
];

export interface ActionsMenuProps {
  /** Accessible name for the trigger, e.g. "Actions for tdd". */
  label: string;
  items: readonly ActionsMenuItem[];
  /** A trigger of the caller's own, in place of the ⋯ glyph. */
  trigger?: ReactNode;
  /** Opens under the trigger at its full width, like Linear's workspace menu. */
  fitTrigger?: boolean;
  /** A grid holds the open state, to open a menu by key. */
  control?: RowMenuControl | null;
}

export function ActionsMenu({
  label,
  items,
  trigger,
  fitTrigger = false,
  control,
}: ActionsMenuProps) {
  // Run once the menu has closed: an open menu traps focus, so an item that
  // moves focus elsewhere would lose it, and a dialog it opens would remember
  // the vanished item as its opener (#1124).
  const pending = useRef<ActionsMenuItem | null>(null);
  const signalId = useId();
  return (
    <DropdownMenu.Root
      open={control?.open}
      onOpenChange={control?.onOpenChange}
    >
      {trigger ? (
        <DropdownMenu.Trigger asChild aria-label={label}>
          {trigger}
        </DropdownMenu.Trigger>
      ) : (
        <DropdownMenu.Trigger
          aria-label={label}
          disabled={items.length === 0}
          className={cn(
            // 24×24 is the floor a pointer target may not go under
            // (WCAG 2.2 SC 2.5.8); the glyph is smaller than its target.
            "inline-flex h-6 w-6 cursor-pointer items-center justify-center rounded-control border border-transparent bg-transparent font-mono text-gray-11 text-meta leading-none",
            HOVER_TRANSITION,
            "enabled:hover:border-gray-7 enabled:hover:bg-gray-3 enabled:hover:text-gray-12",
            "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-9",
            "disabled:cursor-not-allowed disabled:text-gray-11",
          )}
        >
          ⋯
        </DropdownMenu.Trigger>
      )}
      <DropdownMenu.Portal>
        <DropdownMenu.Content
          {...motionMark("float-in")}
          side="bottom"
          align={fitTrigger ? "start" : "end"}
          sideOffset={4}
          onCloseAutoFocus={(event) => {
            const item = pending.current;
            pending.current = null;
            if (control?.restoreFocus()) event.preventDefault();
            if (item?.onSelect === undefined) return;
            // Radix focuses the trigger after this handler, before the action's
            // render (react-focus-scope 1.1.16), so a dialog sees it as opener.
            if (item.movesFocus) event.preventDefault();
            item.onSelect();
          }}
          // bg-gray-2, not gray-3: the highlighted state must read as hover
          // (#388). z-50: above a pane's z-20 (#1124).
          className={cn(
            "z-50 min-w-32 rounded-float border border-gray-7 bg-gray-2 p-tight shadow-float",
            fitTrigger && "w-(--radix-dropdown-menu-trigger-width)",
          )}
        >
          {orderedItems(items).map((item, index, ordered) => {
            const previous = ordered[index - 1];
            // A link and an action never share a group without a divider (#994).
            const separator =
              previous !== undefined &&
              (item.danger !== previous.danger ||
                (!item.danger &&
                  (item.href === undefined) !== (previous.href === undefined)));
            return (
              <Fragment key={item.label}>
                {separator ? (
                  <DropdownMenu.Separator className="-mx-tight my-tight h-px bg-gray-6" />
                ) : null}
                {/* Not Radix's `disabled`: that drops the item from the keyboard (#1067). */}
                <DropdownMenu.Item
                  aria-disabled={item.disabled || undefined}
                  aria-describedby={
                    item.signal === undefined
                      ? undefined
                      : `${signalId}-${index}`
                  }
                  data-disabled={item.disabled ? "" : undefined}
                  onSelect={(event) => {
                    if (item.disabled) {
                      event.preventDefault();
                      return;
                    }
                    pending.current = item;
                  }}
                  asChild={item.href !== undefined}
                  className={cn(
                    "flex h-control cursor-pointer items-center rounded-control px-inline font-ui text-row no-underline outline-none",
                    HOVER_TRANSITION,
                    // data-[highlighted]: Radix's hover + roving focus. gray-3,
                    // not gray-4 — an item is never a standing choice (#388).
                    item.danger
                      ? "text-red-11 data-[highlighted]:bg-red-3 data-[highlighted]:text-red-12"
                      : "text-gray-11 data-[highlighted]:bg-gray-3 data-[highlighted]:text-gray-12",
                    // Stacked so a focused disabled item still reads dim.
                    "data-[disabled]:cursor-not-allowed data-[disabled]:text-gray-11 data-[disabled]:data-[highlighted]:text-gray-11",
                  )}
                >
                  {item.href === undefined ? (
                    item.signal === undefined ? (
                      item.label
                    ) : (
                      <span className="flex grow items-center gap-inline">
                        <span className="grow">{item.label}</span>
                        <SignalDot
                          id={`${signalId}-${index}`}
                          text={item.signal}
                        />
                      </span>
                    )
                  ) : (
                    <a href={item.href} target="_blank" rel="noreferrer">
                      {item.label}
                    </a>
                  )}
                </DropdownMenu.Item>
              </Fragment>
            );
          })}
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  );
}
