import { type CSSProperties, useEffect, useState } from "react";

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

const ROW_ARRIVE_SEQUENCE = 400;
const ROW_ARRIVE_CAP = 8;

export function useRowArrive(cue: number | null): boolean {
  const [ended, setEnded] = useState<number | null>(null);
  useEffect(() => {
    if (cue === null) return;
    const timer = setTimeout(() => setEnded(cue), ROW_ARRIVE_SEQUENCE);
    return () => clearTimeout(timer);
  }, [cue]);
  return cue !== null && ended !== cue;
}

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
