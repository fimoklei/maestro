import type { HarnessStageRow } from "@maestro/core";
import { describe, it } from "vitest";
import { type CopyExample, expectCopyCatalogue } from "../copy-catalogue";
import {
  openProposalCause,
  releaseWithdrawalNotice,
} from "./release-withdrawal-notice-copy";
import {
  refusal,
  refusalExamples,
  WITHDRAW_FROM_RELEASE_CODES,
} from "./server-codes-fixture";

type Item = Pick<
  HarnessStageRow,
  "type" | "name" | "openRequests" | "openByOther"
>;

const ITEMS = [
  { type: "skill", name: "tdd" },
  { type: "prompt", name: "pr-review" },
  { type: "categories", name: "Categories" },
] as const;

const unread = (item: (typeof ITEMS)[number]): Item => ({
  ...item,
  openRequests: null,
  openByOther: false,
});

const OPEN: readonly [string, Pick<Item, "openRequests" | "openByOther">][] = [
  ["one own pull request", { openRequests: [45], openByOther: false }],
  ["two own pull requests", { openRequests: [45, 46], openByOther: false }],
  [
    "three own pull requests",
    { openRequests: [45, 51, 52], openByOther: false },
  ],
  [
    "another contributor's pull request",
    { openRequests: [45], openByOther: true },
  ],
  [
    "two pull requests of another contributor",
    { openRequests: [45, 46], openByOther: true },
  ],
];

const CATALOGUE: readonly CopyExample[] = [
  ...ITEMS.flatMap((item) =>
    refusalExamples(
      `Withdraw from release · ${item.type} · pull requests not read`,
      (error) => releaseWithdrawalNotice(error, unread(item)),
      WITHDRAW_FROM_RELEASE_CODES,
    ),
  ),
  ...ITEMS.flatMap((item) =>
    OPEN.map(
      ([open, read]): CopyExample => [
        `Withdraw from release · ${item.type} · proposal-open · ${open}`,
        releaseWithdrawalNotice(refusal("proposal-open"), {
          ...item,
          ...read,
        }) ?? "",
      ],
    ),
  ),
  ...ITEMS.flatMap((item) =>
    OPEN.map(
      ([open, read]): CopyExample => [
        `Withdraw from release blocked · ${item.type} · ${open}`,
        openProposalCause({ type: item.type, ...read }) ?? "",
      ],
    ),
  ),
  [
    "Withdraw from release blocked · pull requests not read",
    openProposalCause({
      type: "skill",
      openRequests: null,
      openByOther: false,
    }) ?? "",
  ],
];

describe("Withdraw from release refusals", () => {
  it("renders every variant as its catalogue lists it", async () => {
    await expectCopyCatalogue(CATALOGUE);
  });
});
