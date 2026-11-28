export function touchesApm(paths: string[], patterns: string[]): boolean;

type Pull = {
  number: number;
  user: { login: string };
  head: { repo: { full_name: string } | null };
};

export function scopePull(run: {
  eventName: string;
  event: { pull_request?: Pull };
  pulls: Pull[];
  repo: string;
}): { number: number; author: string } | null;

export function apmLegs(range: { floor: string; ceiling: string }): {
  name: string;
  version: string;
  role: "floor" | "ceiling";
}[];
