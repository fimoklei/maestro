let pointerLast = false;
let placing: Element | null = null;

if (typeof document !== "undefined") {
  document.addEventListener(
    "pointerdown",
    () => {
      pointerLast = true;
    },
    true,
  );
  document.addEventListener(
    "keydown",
    () => {
      pointerLast = false;
    },
    true,
  );
}
export function lastInputWasPointer(): boolean {
  return pointerLast;
}
export function placeFocus(
  target: HTMLElement | null | undefined,
  options?: FocusOptions,
): void {
  if (target == null) return;
  placing = target;
  try {
    target.focus(options);
  } finally {
    placing = null;
  }
}
export function focusWasPlaced(target: Element): boolean {
  return placing === target;
}
