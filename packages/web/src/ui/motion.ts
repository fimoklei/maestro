import { createElement, type ReactNode, useEffect, useState } from "react";

const MOTION_DURATIONS = {
  "row-settle": { enter: 1600 },
  "write-pulse": { enter: 1400 },
  "row-arrive": { enter: 240 },
  "pane-enter": { enter: 220, exit: 140 },
  "count-roll": { enter: 260 },
  "float-in": { enter: 150, exit: 120 },
  "toast-in": { enter: 240, exit: 170 },
} as const satisfies Record<string, { enter: number; exit?: number }>;

export type Motion = keyof typeof MOTION_DURATIONS;

export function motionMark(name: Motion): { "data-motion": Motion } {
  return { "data-motion": name };
}

export function RollingCount({ value }: { value: number }): ReactNode {
  const [shown, setShown] = useState(value);
  const [roll, setRoll] = useState<{ from: number; id: number } | null>(null);
  if (value !== shown) {
    setShown(value);
    setRoll({ from: shown, id: (roll?.id ?? 0) + 1 });
  }
  useEffect(() => {
    if (roll === null) return;
    const timer = setTimeout(
      () => setRoll(null),
      MOTION_DURATIONS["count-roll"].enter,
    );
    return () => clearTimeout(timer);
  }, [roll]);
  if (roll === null) return String(value);
  return createElement(
    "span",
    { key: roll.id, ...motionMark("count-roll") },
    createElement(
      "span",
      { "aria-hidden": true, "data-figure": "old" },
      String(roll.from),
    ),
    createElement("span", { "data-figure": "new" }, String(value)),
  );
}

type MotionExitProps = {
  "data-motion": Motion;
  "data-state": "open" | "closed";
};

function prefersReducedMotion(): boolean {
  return (
    window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false
  );
}

export function useMotionExit(
  open: boolean,
  name: Motion,
): { mounted: boolean; props: MotionExitProps } {
  const [shownOpen, setShownOpen] = useState(open);
  const [leaving, setLeaving] = useState(false);
  if (open !== shownOpen) {
    setShownOpen(open);
    setLeaving(!open && !prefersReducedMotion());
  }
  useEffect(() => {
    if (!leaving) return;
    const duration: { enter: number; exit?: number } = MOTION_DURATIONS[name];
    const timer = setTimeout(
      () => setLeaving(false),
      duration.exit ?? duration.enter,
    );
    return () => clearTimeout(timer);
  }, [leaving, name]);
  return {
    mounted: open || leaving,
    props: { "data-motion": name, "data-state": open ? "open" : "closed" },
  };
}
