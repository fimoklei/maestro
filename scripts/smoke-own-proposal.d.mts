import type { HarnessStageRow } from "@maestro/core";

export const OWN_PROPOSAL_SCENARIO: string;

export function seedOwnProposalBranch(paths: {
  work: string;
  bare: string;
  clone: string;
}): void;

export function ownProposalMismatch(read: {
  stages: {
    review:
      | { outcome: "read"; rows: Partial<HarnessStageRow>[] }
      | { outcome: "unknown" | "unavailable" };
  };
}): string | null;
