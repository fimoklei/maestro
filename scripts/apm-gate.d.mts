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
  summary: string[];
};
