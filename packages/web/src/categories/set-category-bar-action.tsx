import type { HarnessPrimitiveType } from "@maestro/core";
import { useContext, useLayoutEffect, useRef, useState } from "react";
import { Button } from "../ui/button";
import type { MenuClosedBy } from "../ui/category-menu";
import { cn } from "../ui/cn";
import { SET_CATEGORY } from "../ui/control-labels";
import { placeFocus } from "../ui/focus-origin";
import { ScreenFocusContext } from "../ui/screen-focus";
import { SetCategoryMenu } from "./set-category-menu";

// The box that would cut the menu off: its nearest scrolling ancestor.
function clippingTop(element: HTMLElement): number {
  for (let at = element.parentElement; at !== null; at = at.parentElement) {
    if (/auto|scroll|hidden/.test(getComputedStyle(at).overflowY)) {
      return at.getBoundingClientRect().top;
    }
  }
  return 0;
}

/** Set category in a selection bar: one category for every selected row. */
export function SetCategoryBarAction({
  type,
  names,
  reread,
  onSelectionSpent,
}: {
  type: HarnessPrimitiveType;
  names: readonly string[];
  /** The screen's own Re-read control. */
  reread: string;
  /** The category is set, so the selection has done its job. */
  onSelectionSpent: () => void;
}) {
  const [open, setOpen] = useState(false);
  // Opens above the bar; below it where the rows above leave too little room.
  const [below, setBelow] = useState(false);
  const button = useRef<HTMLButtonElement>(null);
  const menu = useRef<HTMLDivElement>(null);
  const screenFocus = useContext(ScreenFocusContext);
  const close = (via: MenuClosedBy) => {
    setOpen(false);
    setBelow(false);
    if (via === "picked") {
      // The bar leaves with the selection, so focus goes back to the screen.
      screenFocus?.();
      onSelectionSpent();
    } else if (via !== "press") placeFocus(button.current);
  };
  useLayoutEffect(() => {
    const element = menu.current;
    if (!open || element === null) return;
    if (element.getBoundingClientRect().top < clippingTop(element)) {
      setBelow(true);
    }
  }, [open]);
  return (
    // Not positioned: the menu centres on the bar, so a narrow panel holds it.
    <div className="flex">
      <Button
        className="flex-1 justify-center"
        ref={button}
        size="md"
        variant="quiet"
        aria-expanded={open}
        onClick={() => (open ? close("press") : setOpen(true))}
      >
        {SET_CATEGORY}
      </Button>
      {open ? (
        <div
          ref={menu}
          className={cn(
            "absolute left-1/2 z-30 w-65 -translate-x-1/2",
            below ? "top-full mt-cell" : "bottom-full mb-cell",
          )}
        >
          <SetCategoryMenu
            items={names.map((name) => ({ type, name }))}
            reread={reread}
            onClose={close}
          />
        </div>
      ) : null}
    </div>
  );
}
