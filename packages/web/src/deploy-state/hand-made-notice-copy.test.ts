import { describe, expect, it } from "vitest";
import { HttpError } from "../api/http";
import { type CopyExample, expectCopyCatalogue } from "../copy-catalogue";
import {
  type HandMadeWrite,
  handMadeNotice,
  handMadeOf,
  WRITE_REFUSAL_STEPS,
  withHandMade,
} from "./hand-made-notice-copy";

const WRITES: readonly HandMadeWrite[] = ["deploy", "update", "remove"];

const FOLDERS: readonly [string, readonly string[] | undefined][] = [
  ["no folder named", undefined],
  ["one folder", ["~/.claude/skills/tdd"]],
  ["two folders", ["~/.claude/skills/tdd", "~/.agents/skills/tdd"]],
];

const CATALOGUE: readonly CopyExample[] = WRITES.flatMap((write) =>
  FOLDERS.map(
    ([label, folders]): CopyExample => [
      `Hand-made skill folder · ${write} · ${label}`,
      handMadeNotice(write, folders, ...WRITE_REFUSAL_STEPS[write]),
    ],
  ),
);

const NOTICE = { label: "Deploy outcome unknown", message: "unused" };

describe("Hand-made skill folder copy", () => {
  it("renders every variant as its catalogue lists it", async () => {
    await expectCopyCatalogue(CATALOGUE);
  });

  it("replaces a notice only for a hand-made skill folder refusal", () => {
    const handMade = new HttpError(409, "unused", "hand-made-skill-folder", {
      handMade: ["~/.claude/skills/tdd"],
    });
    expect(withHandMade(NOTICE, handMade, "deploy")).toEqual(
      handMadeNotice(
        "deploy",
        ["~/.claude/skills/tdd"],
        ...WRITE_REFUSAL_STEPS.deploy,
      ),
    );
    expect(
      withHandMade(
        NOTICE,
        new HttpError(409, "unused", "deploy-failed"),
        "deploy",
      ),
    ).toBe(NOTICE);
  });

  it("reads the folders only from a list of paths", () => {
    const body = (handMade: unknown) =>
      handMadeOf(
        new HttpError(409, "unused", "hand-made-skill-folder", { handMade }),
      );
    expect(body(["~/.claude/skills/tdd"])).toEqual(["~/.claude/skills/tdd"]);
    expect(body([])).toBeUndefined();
    expect(body([1])).toBeUndefined();
    expect(handMadeOf(new TypeError("fetch failed"))).toBeUndefined();
  });
});
