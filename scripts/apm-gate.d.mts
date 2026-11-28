export function decide(results: {
  captures: { name: string; result: string }[];
  failedCanaries: string[];
  failedTests: string[];
  testFiles: { path: string; text: string }[];
}): {
  verdict: "merge" | "decision-needed" | "inconclusive";
  summary: string[];
};
