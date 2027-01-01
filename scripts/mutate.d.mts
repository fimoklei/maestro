export function applyMutation(
  source: string,
  find: string,
  replace: string,
): string;
export function failedTests(output: string): string[];
export type Mutation = {
  id: string;
  file: string;
  find: string;
  replace: string;
  tests: string[];
};
export type MutationResult = {
  id: string;
  red: boolean;
  ms: number;
  caughtBy: string[];
};
export function runMutations(input: {
  root: string;
  plan: { command?: string[]; mutations: Mutation[] };
  clones?: number;
  all?: boolean;
}): Promise<MutationResult[]>;
