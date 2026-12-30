import {
  type CSSProperties,
  createElement,
  type ReactNode,
  useEffect,
  useRef,
  useState,
} from "react";
import type { StatusFamily } from "./status-family";

const MOTION_DURATIONS = {
  "row-settle": { enter: 1600 },
  "write-pulse": { enter: 1400 },
  "row-arrive": { enter: 240, sequence: 400 },
  "pane-enter": { enter: 220, exit: 140 },
  "count-roll": { enter: 260 },
  "float-in": { enter: 150, exit: 120 },
  "toast-in": { enter: 240, exit: 170 },
  press: { enter: 160 },
  "dialog-enter": { enter: 200 },
  "notice-in": { enter: 150 },
  "connect-land": { enter: 240 },
} as const satisfies Record<
  string,
  { enter: number; exit?: number; sequence?: number }
>;

export type Motion = keyof typeof MOTION_DURATIONS;

function lastsFor(name: Motion, part: "run" | "exit"): number {
  const duration: { enter: number; exit?: number; sequence?: number } =
    MOTION_DURATIONS[name];
  return (
    (part === "exit" ? duration.exit : duration.sequence) ?? duration.enter
  );
}

function useEndAfter(
  running: unknown,
  name: Motion,
  part: "run" | "exit",
  end: () => void,
): void {
  const endRef = useRef(end);
  endRef.current = end;
  useEffect(() => {
    if (running === null || running === false) return;
    const timer = setTimeout(() => endRef.current(), lastsFor(name, part));
    return () => clearTimeout(timer);
  }, [running, name, part]);
}

export function motionMark(name: Motion): { "data-motion": Motion } {
  return { "data-motion": name };
}

export function writePulseMark(writing: boolean): {
  "data-motion"?: "write-pulse";
} {
  return writing ? { "data-motion": "write-pulse" } : {};
}

const GLOWING: readonly StatusFamily[] = ["good", "attention", "failed"];

export function rowSettleMark(family: StatusFamily | null): {
  "data-motion": "row-settle";
  "data-motion-glow"?: StatusFamily;
} {
  return family !== null && GLOWING.includes(family)
    ? { "data-motion": "row-settle", "data-motion-glow": family }
    : { "data-motion": "row-settle" };
}

const ROW_ARRIVE_CAP = 8;

export function rowArriveMark(
  order: number,
  count: number,
): {
  "data-motion": "row-arrive";
  style: CSSProperties & Record<"--row-arrive-at", number>;
} {
  const last = Math.min(count, ROW_ARRIVE_CAP) - 1;
  return {
    "data-motion": "row-arrive",
    style: { "--row-arrive-at": last <= 0 ? 0 : Math.min(order, last) / last },
  };
}

export function RollingCount({ value }: { value: number }): ReactNode {
  const [shown, setShown] = useState(value);
  const [roll, setRoll] = useState<{ from: number; id: number } | null>(null);
  if (value !== shown) {
    setShown(value);
    setRoll({ from: shown, id: (roll?.id ?? 0) + 1 });
  }
  useEndAfter(roll, "count-roll", "run", () => setRoll(null));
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

function prefersReducedMotion(): boolean {
  return (
    window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false
  );
}

export function useMotionExit(
  open: boolean,
  name: Motion,
): {
  mounted: boolean;
  props: { "data-motion": Motion; "data-state": "open" | "closed" };
} {
  const [shownOpen, setShownOpen] = useState(open);
  const [leaving, setLeaving] = useState(false);
  if (open !== shownOpen) {
    setShownOpen(open);
    setLeaving(!open && !prefersReducedMotion());
  }
  useEndAfter(leaving, name, "exit", () => setLeaving(false));
  return {
    mounted: open || leaving,
    props: { "data-motion": name, "data-state": open ? "open" : "closed" },
  };
}

type Run = { phase: "off" | "gap" | "on"; count: number };

const runTo =
  (count: number, phase: Run["phase"]) =>
  (current: Run): Run =>
    current.count === count ? { ...current, phase } : current;

export function useMotionCue(name: Motion, cue: number | null): boolean {
  const [seen, setSeen] = useState<number | null>(null);
  const [run, setRun] = useState<Run>({ phase: "off", count: 0 });
  if (seen !== cue) {
    setSeen(cue);
    if (cue !== null) {
      setRun({
        phase: run.phase === "on" ? "gap" : "on",
        count: run.count + 1,
      });
    }
  }
  useEndAfter(run.phase === "on" ? run : null, name, "run", () =>
    setRun(runTo(run.count, "off")),
  );
  useEffect(() => {
    if (run.phase !== "gap") return;
    const frame = requestAnimationFrame(() => setRun(runTo(run.count, "on")));
    return () => cancelAnimationFrame(frame);
  }, [run]);
  return run.phase === "on";
}
