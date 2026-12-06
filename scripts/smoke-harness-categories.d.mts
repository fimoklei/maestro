export const HARNESS_CATEGORIES_SCENARIO: string;

export const HARNESS_CATEGORIES_SUMMARY: string;

export function harnessCategoriesMismatch(
  read:
    | { kind: "none" | "unread" }
    | { kind: "faulty"; tag: string }
    | { kind: "listed"; tag: string; count: number; changed: boolean }
    | null,
): string | null;
