import type { MainState } from "./main-state.mjs";

type ReportedIssue = {
  number: number;
  open: boolean;
  body: string;
  closingPulls: number[];
};

type IssueStep =
  | { step: "nothing" }
  | { step: "open"; body: string }
  | { step: "update"; body: string; comment: string | null };

export function issueStep(
  state: MainState,
  issue: ReportedIssue | null,
): IssueStep;

export function watch(
  github: {
    read: (path: string) => Promise<unknown>;
    closingPulls: (issue: number) => Promise<number[]>;
    write: (method: string, path: string, body: object) => Promise<void>;
  },
  options: { operator: string; scheduled: boolean; now: number },
): Promise<void>;
