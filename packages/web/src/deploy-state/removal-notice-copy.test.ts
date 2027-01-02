import type {
  RemoveDeployedSkillError,
  RemovePreflightError,
} from "@maestro/core";
import { describe, expect, it } from "vitest";
import { HttpError } from "../api/http";
import { type CopyExample, expectCopyCatalogue } from "../copy-catalogue";
import { plainText } from "../ui/phrase";
import { RECEIPT_FILE } from "./notice-surface-test-helpers";
import { removalNoticeFor, removeNotice } from "./removal-notice-copy";
import { SKILL_MARKS } from "./skill-mark";

type RemovalCode = RemoveDeployedSkillError | RemovePreflightError;

const WHOLE_RUN: Record<RemovalCode, string | undefined> = {
  "unsupported-primitive-type": "Nothing was removed.",
  "invalid-name": "Nothing was removed.",
  "repo-not-registered": undefined,
  "no-supported-tool": undefined,
  "deployed-diverged-from-lock": "The skill wasn't removed.",
  "not-deployed": "Nothing was removed.",
  "lockfile-malformed": undefined,
  "ref-unresolvable": undefined,
  "deployed-unreadable": undefined,
  "deployed-diverged-pinned-per-skill": "The skill wasn't removed.",
  "kept-diverged-from-lock": "Nothing was removed.",
  "cost-not-acknowledged": "Nothing was removed.",
  "remove-in-progress": undefined,
  "remove-incomplete": undefined,
  "remove-timed-out": undefined,
  "remove-timed-out-unrecorded": undefined,
  "remove-failed": undefined,
  "preflight-failed": undefined,
  "manifest-not-recognised": "Nothing was removed.",
  "manifest-legacy-entry": "Nothing was removed.",
  "operation-unfinished": undefined,
  "destination-symlinked": "Nothing was removed.",
  "hand-made-skill-folder": "Nothing was removed.",
  "deployment-receipt-refused": "Nothing was removed.",
};

const CODES = Object.keys(WHOLE_RUN) as RemovalCode[];

const UNKNOWN_CODE = "a-code-this-build-predates";
const EDITS_IN_CLONE = SKILL_MARKS["edits-in-harness"];

const refusal = (code: string, body?: unknown) =>
  new HttpError(409, "unused", code, body);

const LINKED = [
  { kind: "tool-folder", path: "~/.claude/skills" },
  { kind: "skill-folder", path: "~/.claude/skills/tdd" },
] as const;

const HAND_MADE = ["~/.claude/skills/tdd", "~/.agents/skills/caveman"];

const NAMED_FOLDERS: readonly CopyExample[] = [
  ...LINKED.map(
    (linked): CopyExample => [
      `linked ${linked.kind}`,
      removeNotice(refusal("destination-symlinked", { linked }), null),
    ],
  ),
  [
    "hand-made skill folder named",
    removeNotice(
      refusal("hand-made-skill-folder", { handMade: HAND_MADE.slice(0, 1) }),
      null,
    ),
  ],
  [
    "hand-made skill folders named",
    removeNotice(
      refusal("hand-made-skill-folder", { handMade: HAND_MADE }),
      null,
    ),
  ],
];

const localEditsIn = (body: Record<string, string[]>) =>
  removeNotice(refusal("deployed-diverged-from-lock", body), null);

const CATALOGUE: readonly CopyExample[] = [
  ...[...CODES, UNKNOWN_CODE].map(
    (code): CopyExample => [
      code === UNKNOWN_CODE ? "no known code" : code,
      removeNotice(refusal(code), null),
    ],
  ),
  ...NAMED_FOLDERS,
  [
    "deployment receipt named, copy still there",
    removalNoticeFor(
      "deployment-receipt-refused",
      null,
      "not-removed",
      RECEIPT_FILE,
    ),
  ],
  [
    "local edits in a former Claude Code folder",
    localEditsIn({
      folders: ["~/.claude-work/skills"],
      former: ["~/.claude-work/skills"],
    }),
  ],
  [
    "local edits in two former Claude Code folders",
    localEditsIn({
      folders: ["~/.claude-old/skills", "~/.claude-work/skills"],
      former: ["~/.claude-old/skills", "~/.claude-work/skills"],
    }),
  ],
  [
    "local edits in a former folder and an undetected tool's folder",
    localEditsIn({
      folders: ["~/.agents/skills", "~/.claude-work/skills"],
      notWritten: ["~/.agents/skills"],
      former: ["~/.claude-work/skills"],
    }),
  ],
  ...(
    [
      "deployed-diverged-from-lock",
      "deployed-diverged-pinned-per-skill",
    ] as const
  ).map(
    (code): CopyExample => [
      `${code}, Edits in your clone`,
      removeNotice(refusal(code), EDITS_IN_CLONE),
    ],
  ),
  ...(
    [
      "remove-failed",
      "remove-incomplete",
      "remove-timed-out",
      "remove-timed-out-unrecorded",
    ] as const
  ).flatMap((code): CopyExample[] => [
    [`${code}, copy still there`, removalNoticeFor(code, null, "not-removed")],
    [`${code}, copy gone`, removalNoticeFor(code, null, "removed")],
  ]),
  [
    "manifest-not-recognised, copy still there",
    removalNoticeFor("manifest-not-recognised", null, "not-removed"),
  ],
];

describe("removal notice copy", () => {
  it("renders every variant as its catalogue lists it", async () => {
    await expectCopyCatalogue(CATALOGUE);
  });
});

describe("a removal's sentence about the whole run", () => {
  it("stands apart from the step, only where the reason proves it", () => {
    for (const code of CODES) {
      const { wholeRun, message } = removeNotice(refusal(code), null);
      expect(wholeRun, code).toBe(WHOLE_RUN[code]);
      expect(plainText(message), code).not.toMatch(
        /Nothing was|The skill wasn't/,
      );
    }
  });

  it("stands apart where the server named the folders", () => {
    for (const [label, notice] of NAMED_FOLDERS) {
      expect(notice, label).toMatchObject({ wholeRun: "Nothing was removed." });
    }
  });

  it("is left out where nothing confirmed the outcome", () => {
    expect(removeNotice(new Error("offline"), null).wholeRun).toBeUndefined();
  });
});

describe("a removal from several targets", () => {
  it("states each reason as a removal from one target does", () => {
    for (const code of CODES) {
      expect(removalNoticeFor(code, EDITS_IN_CLONE, "unknown"), code).toEqual(
        removeNotice(refusal(code), EDITS_IN_CLONE),
      );
    }
  });

  it("adds what the probe found to the cause, once", () => {
    for (const code of CODES) {
      const found = (state: "removed" | "not-removed") =>
        plainText(removalNoticeFor(code, null, state).detail ?? "");
      expect(found("removed"), code).toMatch(/The skill is gone\.$/);
      if (code === "remove-incomplete") {
        expect(
          removalNoticeFor(code, null, "not-removed").detail,
        ).toBeUndefined();
      } else {
        expect(found("not-removed"), code).toMatch(
          /The skill is still there\.$/,
        );
      }
    }
    for (const [code, cause] of [
      [
        "lockfile-malformed",
        "The file is present but doesn't parse, so nothing can name what to remove.",
      ],
      [
        "ref-unresolvable",
        "Its reference doesn't point at this skill the way a Maestro deploy would.",
      ],
      [
        "manifest-not-recognised",
        "Maestro edits that list only, and it found another shape.",
      ],
    ] as const) {
      expect(
        plainText(removalNoticeFor(code, null, "not-removed").detail ?? ""),
      ).toBe(`${cause} The skill is still there.`);
    }
  });

  it("never doubts a copy the probe found or proved gone", () => {
    for (const code of CODES) {
      for (const found of ["removed", "not-removed"] as const) {
        const { message, detail } = removalNoticeFor(code, null, found);
        expect(
          `${plainText(message)} ${plainText(detail ?? "")}`,
          `${code}, ${found}`,
        ).not.toMatch(/may be gone|may still be|proved nothing/);
      }
    }
  });

  it("never says the files are still there once the probe proved them gone", () => {
    for (const code of CODES) {
      const { message, detail } = removalNoticeFor(code, null, "removed");
      expect(
        `${plainText(message)} ${plainText(detail ?? "")}`,
        code,
      ).not.toMatch(/files are still|files remain/);
    }
  });
});
