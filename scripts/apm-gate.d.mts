export type GateLine = {
  kind:
    | "canary failed"
    | "test failed"
    | "unread fixture changed"
    | "capture exit changed"
    | "capture failed"
    | "capture throttled";
  name: string;
};

export const LINE_KINDS: readonly GateLine["kind"][];

export function failuresOf(
  report: unknown,
  repoRoot: string,
  lane: string,
): string[];

export function fixtureReaders(paths: string[]): string[];

export function decide(results: {
  captures: {
    name: string;
    result: string;
    text?: string;
    main?: string | null;
  }[];
  failedCanaries: string[];
  failedTests: string[];
  testFiles: { path: string; text: string }[];
  role: "floor" | "ceiling";
}): {
  verdict: "merge" | "decision-needed" | "inconclusive";
  summary: GateLine[];
};
