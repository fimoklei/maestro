import { useEffect, useState } from "react";
import type { StatusFamily } from "./status-family";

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

export type MotionProps = {
  "data-motion"?: Motion;
  "data-motion-glow"?: StatusFamily;
};

const GLOWING: readonly StatusFamily[] = ["good", "attention", "failed"];

type Cue = string | number | null;

type Run = { phase: "still" | "restart" | "on"; count: number };

export function useMotionCue(
  name: Motion,
  cue: Cue,
  family?: StatusFamily,
): MotionProps {
  const [seen, setSeen] = useState(cue);
  const [run, setRun] = useState<Run>({ phase: "still", count: 0 });
  if (seen !== cue) {
    setSeen(cue);
    if (cue !== null) {
      setRun({
        phase: run.phase === "still" ? "on" : "restart",
        count: run.count + 1,
      });
    }
  }
  useEffect(() => {
    if (run.phase === "still") return;
    const settle = (phase: Run["phase"]) =>
      setRun((current) =>
        current.count === run.count ? { ...current, phase } : current,
      );
    if (run.phase === "restart") {
      const frame = requestAnimationFrame(() => settle("on"));
      return () => cancelAnimationFrame(frame);
    }
    const timer = setTimeout(
      () => settle("still"),
      MOTION_DURATIONS[name].enter,
    );
    return () => clearTimeout(timer);
  }, [run, name]);
  if (run.phase !== "on") return {};
  return {
    "data-motion": name,
    ...(family !== undefined && GLOWING.includes(family)
      ? { "data-motion-glow": family }
      : {}),
  };
}
