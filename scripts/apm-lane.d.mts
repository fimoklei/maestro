export function touchesApm(paths: string[], patterns: string[]): boolean;

export function scopePull(run: {
  eventName: string;
  event: unknown;
  pulls: unknown[];
  repo: string;
}): { number: number; author: string } | null;

export function apmLegs(range: { floor: string; ceiling: string }): {
  name: string;
  version: string;
  role: "floor" | "ceiling";
}[];
