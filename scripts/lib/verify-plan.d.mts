export type VerifyStep = {
  name: string;
  command: string;
  args: string[];
  log: string;
  writesOwnLog: boolean;
};

export function verifyPlan(argv: string[]): {
  force: boolean;
  reuses: boolean;
  steps: VerifyStep[];
};
