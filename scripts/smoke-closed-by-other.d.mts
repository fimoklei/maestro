import type { HarnessStageRow } from "@maestro/core";

export const CLOSED_BY_OTHER_SCENARIO: string;
export const CLOSED_BY_OTHER_SUMMARY: string;

export function closedRequests(input: {
  ownerRepo: string;
  headOid: string;
}): Record<string, unknown>[];

export function closedByOtherMismatch(read: {
  stages: {
    review:
      | { outcome: "read"; rows: Partial<HarnessStageRow>[] }
      | { outcome: "unknown" | "unavailable" };
  };
}): string | null;
