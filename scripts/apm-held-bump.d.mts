import type { GateLine } from "./apm-gate.mjs";

export type Leg = {
  version: string;
  role: "floor" | "ceiling";
  verdict: "merge" | "decision-needed" | "inconclusive" | null;
  summary: GateLine[];
};

export function nextStep(run: {
  legs: Leg[];
  attempt: number;
}): "hold" | "clear" | "retry" | "none";

export const MARKER: string;

export function commentBody(run: {
  legs: Leg[];
  runUrl: string;
  head: string;
}): string;

export function runsToRetry(
  runs: {
    id: number;
    attempt: number;
    status: string;
    conclusion: string | null;
    jobs: {
      name: string;
      steps: { name: string; conclusion: string | null }[];
    }[];
  }[],
): number[];

export function ownHeads(
  pulls: { head: { sha: string; repo: { full_name: string } | null } }[],
  repo: string,
): string[];

export function readLeg(
  expected: { version: string; role: "floor" | "ceiling" },
  text: string | null,
): Leg;
