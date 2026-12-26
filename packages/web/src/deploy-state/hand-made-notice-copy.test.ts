import { describe, expect, it } from "vitest";
import { HttpError } from "../api/http";
import { type CopyExample, expectCopyCatalogue } from "../copy-catalogue";
import { readNotice } from "../test-utils";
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

const REFUSED: Record<HandMadeWrite, readonly [string, readonly string[]][]> = {
  deploy: [
    [" · only this skill refused", ["tdd"]],
    [" · whole deploy stopped", ["tdd", "code-review"]],
  ],
  update: [["", []]],
  remove: [["", []]],
};

const CATALOGUE: readonly CopyExample[] = WRITES.flatMap((write) =>
  REFUSED[write].flatMap(([scope, refused]) =>
    FOLDERS.map(
      ([label, folders]): CopyExample => [
        `Hand-made skill folder · ${write}${scope} · ${label}`,
        handMadeNotice(write, folders, refused, ...WRITE_REFUSAL_STEPS[write]),
      ],
    ),
  ),
);

const ONLY_THIS_SKILL = "This folder has the same name as the skill.";
const ONLY_THIS_SKILL_FOLDERS =
  "These folders have the same name as the skill.";
const WHOLE_DEPLOY =
  "A deploy reinstalls every skill on this target, so a folder with the same name as a skill blocks the whole deploy.";

const WINDOWS = "C:\\Users\\dev\\.claude\\skills\\tdd";
const POSIX = "/Users/dev/.claude/skills/tdd";

const NOTICE = { label: "Deploy outcome unknown", message: "unused" };

describe("The cause of a deploy refused over a hand-made skill folder", () => {
  it.each([
    ["Windows", [WINDOWS], ["tdd"], ONLY_THIS_SKILL],
    ["POSIX", [POSIX], ["tdd"], ONLY_THIS_SKILL],
    ["two folders", [WINDOWS, POSIX], ["tdd"], ONLY_THIS_SKILL_FOLDERS],
    ["Windows, another skill's folder", [WINDOWS], ["docs"], WHOLE_DEPLOY],
    ["POSIX, another skill's folder", [POSIX], ["docs"], WHOLE_DEPLOY],
    [
      "one of two folders is another skill's",
      [POSIX, "/Users/dev/.claude/skills/docs"],
      ["tdd"],
      WHOLE_DEPLOY,
    ],
    [
      "Windows, two skills refused and the folder named after one",
      [WINDOWS],
      ["tdd", "docs"],
      WHOLE_DEPLOY,
    ],
    [
      "POSIX, two skills refused and the folder named after one",
      [POSIX],
      ["tdd", "docs"],
      WHOLE_DEPLOY,
    ],
    ["a retry of the whole operation", [POSIX], [], WHOLE_DEPLOY],
    ["no folder named", undefined, ["tdd"], undefined],
  ] as const)("%s", (_, folders, refused, cause) => {
    expect(
      handMadeNotice("deploy", folders, refused, ...WRITE_REFUSAL_STEPS.deploy)
        .detail,
    ).toBe(cause);
  });
});

describe("Hand-made skill folder copy", () => {
  it("renders every variant as its catalogue lists it", async () => {
    await expectCopyCatalogue(CATALOGUE);
  });

  it("replaces an update's or a removal's notice, whole run included, only for a hand-made skill folder refusal", () => {
    const handMade = new HttpError(409, "unused", "hand-made-skill-folder", {
      handMade: ["~/.claude/skills/tdd"],
    });
    const [outcome, again] = WRITE_REFUSAL_STEPS.update;
    expect(readNotice(withHandMade(NOTICE, handMade, "update"))).toEqual({
      label: "Hand-made skill folder",
      message: `${outcome} Rename or move the folder ~/.claude/skills/tdd, ${again}`,
      detail:
        "Maestro didn't create this folder, and it has the same name as a deployed skill.",
    });
    expect(
      withHandMade(
        NOTICE,
        new HttpError(409, "unused", "update-failed"),
        "update",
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
