export interface LintStep {
  name: string;
  args: string[];
}

export interface LintResult {
  name: string;
  exitCode: number;
  output: string;
}

export const LINT_STEPS: LintStep[];

export function runSteps(run: {
  root: string;
  steps: LintStep[];
  limit: number;
}): Promise<LintResult[]>;
