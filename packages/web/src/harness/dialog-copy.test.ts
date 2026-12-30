import type {
  HarnessChange,
  ReleaseWithdrawal,
  StructuralProblem,
  WithdrawEffect,
} from "@maestro/core";
import { describe, expect, expectTypeOf, it } from "vitest";
import { type CopyExample, expectCopyCatalogue } from "../copy-catalogue";
import { plainText } from "../ui/phrase";
import {
  deletionTitle,
  NEXT_RELEASE_COMMIT_FACT,
  NEXT_RELEASE_COMMIT_HINT,
} from "./deletion-copy";
import {
  CLONE_CHECKING,
  type ConfirmationBody,
  DISCARD_HINT,
  discardBody,
  discardTitle,
  EMPTY_RELEASE_PLAN,
  FINDING_TEXT,
  inFlightNotice,
  listReleaseWithdrawalChanges,
  listWithdrawBody,
  NO_CHANGE_SINCE_RELEASE,
  PENDING_RELEASE_COLUMNS,
  PULL_REQUEST_FACT,
  RELEASE_WITHDRAWAL_CHECKING,
  RESTORE_KEEPS_PROPOSAL,
  RESTORED_FROM_FACT,
  RESTORED_FROM_HINT,
  ROOT_SKILL_FILE,
  releaseDescription,
  releaseWithdrawalChanges,
  releaseWithdrawalStays,
  releaseWithdrawalTitle,
  restoreBody,
  restoreTitle,
  rootSkillFileNotice,
  skillCheckProblem,
  skillChecksNotice,
  unmergedChangeProblem,
  unproposedNotice,
  WITHDRAW_CHECK_FAILED_NOTICE,
  WITHDRAW_CHECKING,
  withdrawBody,
  withdrawTitle,
} from "./dialog-copy";

const TYPES = ["skill", "prompt"] as const;

const HARNESS_CHANGES = [
  "addition",
  "edit",
  "deletion",
  "rename",
] as const satisfies readonly HarnessChange[];

const WITHDRAW_EFFECTS = [
  "deleted",
  "replaced",
  "put-back",
  "unchanged",
] as const satisfies readonly WithdrawEffect[];

const paragraphs = ({ changes, stays }: ConfirmationBody) =>
  stays === null ? [changes] : [changes, stays];

const withdrawBodies = TYPES.flatMap((type) =>
  WITHDRAW_EFFECTS.flatMap((effect) =>
    [true, false].map(
      (closesRequest): CopyExample => [
        `Withdraw proposal body · ${type} · ${effect} · ${closesRequest ? "pull request open" : "no pull request"}`,
        paragraphs(withdrawBody(type, effect, closesRequest)),
      ],
    ),
  ),
);

const ITEM_WITHDRAWALS = [
  { type: "skill", effect: "takes-out", pendingProposal: null },
  { type: "skill", effect: "reverts", pendingProposal: null },
  { type: "skill", effect: "brings-back", pendingProposal: null },
  {
    type: "skill",
    effect: "renames-back",
    previousName: "tdd",
    pendingProposal: null,
  },
] as const satisfies readonly ReleaseWithdrawal[];

const releaseWithdrawalBodies = ITEM_WITHDRAWALS.map(
  (withdrawal): CopyExample => [
    `Withdraw from release body · ${withdrawal.effect}`,
    releaseWithdrawalChanges("testing", withdrawal),
  ],
);

const releaseWithdrawalStaysTexts = TYPES.flatMap((type) =>
  [...HARNESS_CHANGES, null].map(
    (pendingProposal): CopyExample => [
      `Withdraw from release stays · ${type} · ${pendingProposal === null ? "clone stays as it is" : `${pendingProposal} moves to Pending proposal`}`,
      releaseWithdrawalStays(type, pendingProposal),
    ],
  ),
);

const listReleaseWithdrawalBodies = (
  ["takes-out", "reverts", "brings-back"] as const
).flatMap((effect) =>
  [45, null].map(
    (merged): CopyExample => [
      `Withdraw categories from release body · ${effect} · ${merged === null ? "no merged pull request known" : "merged pull request known"}`,
      listReleaseWithdrawalChanges(effect, merged),
    ],
  ),
);

const CATALOGUE: readonly CopyExample[] = [
  ["Release description", releaseDescription("v2.0.0")],
  ["Pending release column · name", PENDING_RELEASE_COLUMNS.name],
  ["Pending release column · change", PENDING_RELEASE_COLUMNS.change],
  ["Pending release column · author", PENDING_RELEASE_COLUMNS.author],
  ["Empty release plan · after a release", EMPTY_RELEASE_PLAN.released],
  [
    "Empty release plan · before the first release",
    EMPTY_RELEASE_PLAN.unreleased,
  ],
  ["No change since release", NO_CHANGE_SINCE_RELEASE],
  ["Discard change title", discardTitle("tdd")],
  ...TYPES.map(
    (type): CopyExample => [
      `Discard change body · ${type}`,
      paragraphs(discardBody(type, "replaced")),
    ],
  ),
  ["Discard change hint", DISCARD_HINT],
  ["Restore title", restoreTitle("tdd")],
  ...TYPES.map(
    (type): CopyExample => [`Restore body · ${type}`, restoreBody(type)],
  ),
  ["Restore keeps the proposal", RESTORE_KEEPS_PROPOSAL],
  ["Restored from fact", RESTORED_FROM_FACT],
  ["Restored from hint", RESTORED_FROM_HINT],
  ["Clone check running", CLONE_CHECKING],
  ["Withdraw proposal title", withdrawTitle("tdd")],
  ...withdrawBodies,
  ["Pull request fact", PULL_REQUEST_FACT],
  ["Withdraw proposal check running", WITHDRAW_CHECKING],
  [
    "Changes not yet proposed",
    unproposedNotice(["skills/tdd/SKILL.md", "skills/tdd/notes.md"]) ?? "",
  ],
  ["Withdraw proposal check failed", WITHDRAW_CHECK_FAILED_NOTICE],
  [
    "Withdraw categories proposal body · pull request open",
    listWithdrawBody(45),
  ],
  [
    "Withdraw categories proposal body · no pull request",
    listWithdrawBody(null),
  ],
  ["Withdraw from release title", releaseWithdrawalTitle("testing")],
  ...releaseWithdrawalBodies,
  ...releaseWithdrawalStaysTexts,
  ...listReleaseWithdrawalBodies,
  ["Withdraw from release check running", RELEASE_WITHDRAWAL_CHECKING],
  ...(["import", "update", "publish", "publish-blocked"] as const).map(
    (step): CopyExample => [
      `Skill checks notice · ${step}`,
      skillChecksNotice(step, ["SKILL.md is over 500 lines."]),
    ],
  ),
  ...(Object.keys(FINDING_TEXT) as StructuralProblem[]).map(
    (problem): CopyExample => [
      `Skill check · Pending release row · ${problem}`,
      skillCheckProblem(problem),
    ],
  ),
  ["Other changes not merged · one item", inFlightNotice(["research"]) ?? ""],
  [
    "Other changes not merged · three items",
    inFlightNotice(["research", "standup", "tdd"]) ?? "",
  ],
  ...(["skill", "prompt", "categories"] as const).map(
    (type): CopyExample => [
      `Another change not merged · Pending release row · ${type}`,
      unmergedChangeProblem(type),
    ],
  ),
  ["Root SKILL.md notice", rootSkillFileNotice("main")],
  ["Root SKILL.md fact", ROOT_SKILL_FILE],
  ...Object.entries(FINDING_TEXT).map(
    ([problem, text]): CopyExample => [`Release check · ${problem}`, text],
  ),
];

describe("Harness dialog copy", () => {
  it("renders every variant as its catalogue lists it", async () => {
    await expectCopyCatalogue(CATALOGUE);
  });

  it("states the next release commit the author confirms against (#1731)", () => {
    expect(deletionTitle("tdd")).toBe("Delete tdd");
    expect(NEXT_RELEASE_COMMIT_FACT).toBe("Next release commit");
    expect(NEXT_RELEASE_COMMIT_HINT).toBe(
      "If the next release changes before you confirm, nothing is pushed.",
    );
  });

  it("names deployed copies only for a skill whose folder stays in the clone", () => {
    expect(discardBody("skill", "replaced").stays).not.toBeNull();
    expect(discardBody("prompt", "replaced").stays).toBeNull();
    expect(withdrawBody("skill", "replaced", false).stays).not.toBeNull();
    expect(withdrawBody("skill", "put-back", false).stays).not.toBeNull();
    expect(withdrawBody("skill", "deleted", false).stays).toBeNull();
    expect(withdrawBody("prompt", "replaced", false).stays).toBeNull();
  });

  it("says the clone stays as it is where a withdrawal leaves it unchanged", () => {
    expect(withdrawBody("skill", "unchanged", true).stays).toBe(
      plainText(releaseWithdrawalStays("prompt", null)),
    );
  });

  it("moves the change to Pending proposal only where the clone keeps it", () => {
    expect(plainText(releaseWithdrawalStays("prompt", "edit"))).toContain(
      "Pending proposal",
    );
    expect(plainText(releaseWithdrawalStays("prompt", null))).not.toContain(
      "Pending proposal",
    );
  });

  it("raises a notice only where there is something to warn about", () => {
    expect(inFlightNotice([])).toBeNull();
    expect(unproposedNotice([])).toBeNull();
    expect(inFlightNotice(["research"])?.level).toBe("warning");
    expect(unproposedNotice(["skills/tdd/SKILL.md"])?.level).toBe("warning");
  });

  it("states Discard change only for the replaced effect", () => {
    expectTypeOf(discardBody).parameter(1).toEqualTypeOf<"replaced">();
  });

  it("blocks Withdraw proposal when the check failed", () => {
    expect(WITHDRAW_CHECK_FAILED_NOTICE.level).toBe("error");
  });

  it("warns about skill checks without blocking, and blocks a root SKILL.md", () => {
    expect(skillChecksNotice("import", []).level).toBe("warning");
    expect(skillChecksNotice("import", ["x"]).items).toEqual(["x"]);
    expect(rootSkillFileNotice("main").level).toBe("error");
  });
});
