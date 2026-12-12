import { describe, expect, it } from "vitest";
import { type CopyExample, expectCopyCatalogue } from "../copy-catalogue";
import {
  DELETION_COPY,
  deleteFromHarness,
  deletionTitle,
  NEXT_RELEASE_COMMIT_FACT,
  NEXT_RELEASE_COMMIT_HINT,
  openRequestNotice,
  ownChangeNotice,
  targetsKeepSkills,
} from "./deletion-copy";

const TYPES = ["skill", "prompt"] as const;

const NAME = { skill: "tdd", prompt: "pr-review" } as const;

const CATALOGUE: readonly CopyExample[] = [
  ["Delete title", deletionTitle("tdd")],
  ...TYPES.flatMap((type): CopyExample[] => {
    const words = DELETION_COPY[type];
    return [
      [`Delete label · ${type}`, words.label],
      [`Deletes from the clone · ${type}`, words.inClone(NAME[type])],
      [`Deletes the only copy · ${type}`, words.localOnly(NAME[type])],
      [`Proposes the deletion · ${type}`, words.proposes],
      [`Kept until the next release · ${type}`, words.keeps(NAME[type])],
    ];
  }),
  ["Targets keep · one skill", targetsKeepSkills(1)],
  ["Targets keep · several skills", targetsKeepSkills(2)],
  ["Next release commit fact", NEXT_RELEASE_COMMIT_FACT],
  ["Next release commit hint", NEXT_RELEASE_COMMIT_HINT],
  ...(["harness", "skills", "prompts"] as const).map(
    (screen): CopyExample => [
      `Delete from the Harness · ${screen} screen`,
      deleteFromHarness(screen),
    ],
  ),
  ["Change not yet proposed", ownChangeNotice("tdd")],
  ...TYPES.map(
    (type): CopyExample => [
      `Open pull request deletes instead · ${type}`,
      openRequestNotice(type, NAME[type], { number: 45, author: "mira" }) ?? "",
    ],
  ),
];

describe("the Delete dialog's words", () => {
  it("renders every variant as its catalogue lists it", async () => {
    await expectCopyCatalogue(CATALOGUE);
  });

  it("warns about an open pull request only when one exists", () => {
    expect(openRequestNotice("skill", "tdd", null)).toBeNull();
    expect(
      openRequestNotice("skill", "tdd", { number: 45, author: "mira" })?.level,
    ).toBe("warning");
    expect(ownChangeNotice("tdd").level).toBe("warning");
  });
});
