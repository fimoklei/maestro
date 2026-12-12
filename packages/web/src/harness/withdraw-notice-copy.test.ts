import { describe, it } from "vitest";
import { type CopyExample, expectCopyCatalogue } from "../copy-catalogue";
import { refusalExamples, WITHDRAW_CODES } from "./server-codes-fixture";
import { type WithdrawContext, withdrawNotice } from "./withdraw-notice-copy";

const ITEMS = [
  { type: "skill", name: "tdd", branch: "maestro/tdd" },
  { type: "prompt", name: "pr-review", branch: "maestro/prompt.pr-review" },
  { type: "categories", name: "Categories", branch: "maestro/categories" },
] as const;

const NAMES_THE_REQUEST = ["replace-failed", "branch-delete-failed"] as const;

const examples = (context: WithdrawContext, codes: readonly string[]) =>
  refusalExamples(
    `Withdraw proposal · ${context.type} · ${context.number === null ? "no pull request" : "pull request open"}`,
    (error) => withdrawNotice(error, context),
    codes,
  );

const CATALOGUE: readonly CopyExample[] = ITEMS.flatMap((item) => [
  ...examples({ ...item, number: 45 }, WITHDRAW_CODES),
  ...examples({ ...item, number: null }, NAMES_THE_REQUEST).slice(0, -1),
]);

describe("Withdraw proposal refusals", () => {
  it("renders every variant as its catalogue lists it", async () => {
    await expectCopyCatalogue(CATALOGUE);
  });
});
