import type {
  HarnessChange,
  HarnessStage,
  HarnessStageRow,
  StageStatus,
} from "@maestro/core";
import { describe, expect, it } from "vitest";
import { type CopyExample, expectCopyCatalogue } from "../copy-catalogue";
import { machineValues, unselectedControls } from "../test-utils";
import { plainText } from "../ui/phrase";
import { CHANGE_WORD } from "./change-words";
import {
  ALL_RELEASED,
  alsoInWords,
  changeSentence,
  correctionLine,
  crossStageLine,
  deployedCopiesLine,
  detailSentence,
  harnessCounts,
  JOURNEY_EMPTY,
  PULL_REQUEST_CARD,
  paneDetailSentence,
  pullRequestState,
  requestedReviewers,
  reviewerLine,
  reviewWord,
  SELECT_PRIMITIVES,
  STAGE_NAMES,
  type StageContext,
  selectAllUnder,
  selectionBlock,
  selectRowLabel,
  statusReading,
} from "./stage-copy";
import { pullRequest } from "./stage-row-fixture";

// Contract tests: the words live once, in the copy module and the rendered
// Harness tests. These prove the rules every reading and sentence keeps.

const row = (
  stage: HarnessStage,
  status: StageStatus,
  over: Partial<HarnessStageRow> = {},
): HarnessStageRow => ({
  stage,
  type: "skill",
  name: "tdd",
  path: ".apm/skills/tdd",
  branch: "maestro/tdd",
  status,
  change: "edit",
  requests: [],
  reviewers: [],
  comparison: null,
  alsoIn: [],
  concurrentChange: false,
  waitingOn: null,
  localOnly: false,
  remoteTree: null,
  restorable: false,
  onDisk: false,
  ownsBranch: false,
  previousName: null,
  openRequests: [],
  openByOther: false,
  mergedRequest: null,
  ...over,
});

// A Record so a status core adds, or one it drops, fails the typecheck until
// the list matches the union.
const ALL_STATUSES = Object.keys({
  "not-yet-proposed": true,
  "new-local-work": true,
  draft: true,
  "waiting-for-review": true,
  "changes-requested": true,
  "approved-awaiting-merge": true,
  "pull-request-missing": true,
  "proposal-merged": true,
  "proposal-closed": true,
  "multiple-pull-requests": true,
  "proposed-by-other": true,
  "not-yet-released": true,
} satisfies Record<StageStatus, true>) as StageStatus[];

const CHANGES: HarnessChange[] = ["addition", "edit", "deletion", "rename"];

const CONTEXT = {
  releasedVersion: "v1.4.0",
  origin: "github.com/acme/harness",
};
const request = pullRequest(45);

// Every status a row of the author's own work shows a sentence for.
const OWN_STATUSES = ALL_STATUSES.filter(
  (status) => status !== "proposed-by-other",
);

const detail = (
  status: StageStatus,
  over: Partial<HarnessStageRow> = {},
  context: StageContext = CONTEXT,
) =>
  detailSentence(
    row("pending-review", status, {
      requests: [request],
      previousName: "testing",
      ...over,
    }),
    context,
  );

// Five families, word first (#994): the reading survives without colour.
describe("status readings", () => {
  it("leaves every expected reading neutral", () => {
    for (const [stage, status] of [
      ["pending-proposal", "not-yet-proposed"],
      ["pending-proposal", "new-local-work"],
      ["pending-review", "draft"],
      ["pending-review", "waiting-for-review"],
      ["pending-review", "proposal-merged"],
      ["pending-release", "not-yet-released"],
    ] as [HarnessStage, StageStatus][]) {
      expect(statusReading(row(stage, status)).family).toBe("neutral");
    }
  });

  it("never gives a stage reading the failed or unknown family", () => {
    // A failed press is a notice, and unknown sits on a group header (#994).
    for (const status of ALL_STATUSES) {
      expect(["neutral", "attention", "good"]).toContain(
        statusReading(row("pending-review", status)).family,
      );
    }
  });

  it("marks the four stuck Pending review readings for attention with ⚠", () => {
    for (const status of [
      "changes-requested",
      "pull-request-missing",
      "proposal-closed",
      "multiple-pull-requests",
    ] as const) {
      expect(statusReading(row("pending-review", status))).toMatchObject({
        family: "attention",
        glyph: "⚠",
      });
    }
  });

  it("names the contributor a proposal waits on, in the neutral family", () => {
    const reading = statusReading(
      row("pending-review", "proposed-by-other", { waitingOn: "teammate" }),
    );

    expect(reading.family).toBe("neutral");
    expect(reading.word).toMatch(/\bteammate$/);
  });

  it("reads an approved proposal as good", () => {
    expect(
      statusReading(row("pending-review", "approved-awaiting-merge")),
    ).toMatchObject({ family: "good", glyph: "✓" });
  });

  it("gives every status a word of its own, capitalised", () => {
    const words = ALL_STATUSES.map(
      (status) => statusReading(row("pending-review", status)).word,
    );

    expect(new Set(words).size).toBe(ALL_STATUSES.length);
    for (const word of words) {
      expect(word[0], word).toBe(word[0]?.toUpperCase());
    }
  });

  // The Change column names the kind, so a status never does (#1399).
  it("reads a deletion's status as any other row's", () => {
    for (const change of CHANGES) {
      for (const status of ALL_STATUSES) {
        expect(
          statusReading(row("pending-review", status, { change })),
        ).toEqual(statusReading(row("pending-review", status)));
      }
    }
  });
});

// What merging the row's change does to the Harness (#1399).
describe("the Change column", () => {
  it("names each change by a word of its own", () => {
    expect(new Set(Object.values(CHANGE_WORD)).size).toBe(CHANGES.length);
  });

  it.each(CHANGES)(
    "states what the %s does to the Harness, setting the Harness apart",
    (change) => {
      const copy = changeSentence(
        row("pending-release", "not-yet-released", {
          change,
          previousName: "testing",
        }),
        CONTEXT,
      );

      expect(plainText(copy)).toMatch(/^This change .*\btdd\b/);
      expect(machineValues(copy)).toEqual(["github.com/acme/harness"]);
    },
  );

  it("states every change in a sentence of its own", () => {
    const sentences = CHANGES.map((change) =>
      plainText(
        changeSentence(
          row("pending-release", "not-yet-released", { change }),
          CONTEXT,
        ),
      ),
    );

    expect(new Set(sentences).size).toBe(CHANGES.length);
  });

  // The release read can miss the old name; the sentence never invents one.
  it("states a rename without the old name when the read has none", () => {
    const rename = (previousName: string | null) =>
      plainText(
        changeSentence(
          row("pending-release", "not-yet-released", {
            change: "rename",
            previousName,
          }),
          CONTEXT,
        ),
      );

    expect(rename("testing")).toContain("testing");
    expect(rename(null)).not.toMatch(/ to tdd/);
  });
});

describe("Detail sentences", () => {
  // Cause first, then `Select {control} to {result}` naming the row's own
  // control (#838). A status with no cockpit control names the place instead.
  it.each<[StageStatus, string | null]>([
    ["not-yet-proposed", "Propose change"],
    ["new-local-work", "Update proposal"],
    ["draft", "View pull request"],
    ["waiting-for-review", null],
    ["changes-requested", "Update proposal"],
    ["approved-awaiting-merge", "View pull request"],
    ["pull-request-missing", "Create pull request"],
    ["proposal-merged", "Re-read Harness"],
    ["proposal-closed", "Reopen proposal"],
    ["multiple-pull-requests", null],
    ["not-yet-released", "Create a release"],
  ])("names the control of a %s row: %s", (status, control) => {
    for (const change of CHANGES) {
      const text = plainText(detail(status, { change }));
      const selected = [...text.matchAll(/[Ss]elect (.+?) (?:to|under) /g)].map(
        (match) => match[1],
      );

      expect(selected, `${status} ${change}`).toEqual(
        control === null ? [] : [control],
      );
    }
  });

  it("gives every status a sentence of its own", () => {
    const sentences = OWN_STATUSES.map((status) => plainText(detail(status)));

    expect(new Set(sentences).size).toBe(OWN_STATUSES.length);
  });

  it.each<StageStatus>([
    "not-yet-proposed",
    "draft",
    "waiting-for-review",
    "changes-requested",
    "approved-awaiting-merge",
    "proposal-merged",
    "not-yet-released",
  ])("speaks of the deletion on a deleting %s row", (status) => {
    const deletion = plainText(detail(status, { change: "deletion" }));

    expect(deletion).toMatch(/delet/);
    expect(deletion).not.toEqual(plainText(detail(status)));
  });

  it("names the pull request it speaks of", () => {
    for (const status of [
      "new-local-work",
      "draft",
      "waiting-for-review",
      "changes-requested",
      "approved-awaiting-merge",
      "proposal-merged",
      "proposal-closed",
    ] as const) {
      expect(plainText(detail(status)), status).toContain("#45");
    }
  });

  it("names the row's own type wherever a sentence names one", () => {
    const prompt = {
      type: "prompt",
      name: "pr-review",
      path: ".maestro/prompts/pr-review.md",
      branch: "maestro/prompt.pr-review",
    } as const;
    for (const status of ALL_STATUSES) {
      for (const change of CHANGES) {
        for (const waitingOn of [null, "octocat"]) {
          const over = { change, waitingOn, onDisk: true };
          const skill = plainText(detail(status, over));
          const text = plainText(detail(status, { ...over, ...prompt }));
          const at = `${status} ${change} ${waitingOn}`;

          expect(text, at).not.toMatch(/skill|folder/);
          expect(/\bprompt\b/.test(text), at).toBe(/\bskill\b/.test(skill));
        }
      }
    }
  });

  it("states what a rename was renamed from", () => {
    expect(
      plainText(detail("not-yet-released", { change: "rename" })),
    ).toContain("testing");
  });

  // Over a default-branch copy the row also offers Discard change (#1375).
  it("names both controls on a change to a skill the default branch holds", () => {
    const sentence = plainText(
      detailSentence(
        row("pending-proposal", "not-yet-proposed", {
          remoteTree: "remote-tdd",
        }),
        CONTEXT,
      ),
    );

    expect(
      [...sentence.matchAll(/[Ss]elect (Propose change|Discard change)/g)].map(
        (match) => match[1],
      ),
    ).toEqual(["Propose change", "Discard change"]);
  });

  // One next action: Restore skill stays in the row menu (#1396).
  it("names Propose change alone on a restorable deleted row", () => {
    const deleted = (restorable: boolean) =>
      detailSentence(
        row("pending-proposal", "not-yet-proposed", {
          change: "deletion",
          restorable,
        }),
        CONTEXT,
      );

    expect(deleted(true)).toEqual(deleted(false));
    expect(plainText(deleted(true))).not.toMatch(/Restore skill/);
  });

  // Every row says the same: none offers a write while the request is open.
  it.each<[HarnessStage, StageStatus]>([
    ["pending-review", "proposed-by-other"],
    ["pending-proposal", "new-local-work"],
    ["pending-proposal", "not-yet-proposed"],
  ])(
    "tells the author to wait on another contributor's request in %s, %s",
    (stage, status) => {
      const sentence = plainText(
        detailSentence(
          row(stage, status, {
            requests: [{ ...request, author: "teammate", byOther: true }],
            waitingOn: "teammate",
          }),
          CONTEXT,
        ),
      );

      expect(sentence).toMatch(/^teammate .*#45/);
      expect(sentence).not.toMatch(/Select/);
    },
  );

  // Their request is theirs to reopen, so the sentence names the author's own way on.
  it.each([
    ["an edit", "edit" as const, true, "Propose change"],
    [
      "a deletion whose folder is gone",
      "deletion" as const,
      false,
      "View pull request",
    ],
  ])(
    "names no reopen on another contributor's closed request for %s",
    (_, change, onDisk, step) => {
      const sentence = plainText(
        detail("proposal-closed", {
          requests: [{ ...request, author: "teammate", byOther: true }],
          change,
          onDisk,
        }),
      );

      expect(sentence).toMatch(new RegExp(`^teammate's .*Select ${step}`));
      expect(sentence).not.toMatch(/Reopen proposal/);
    },
  );

  // The menu offers no Reopen proposal here, so the sentence names none (#1384).
  it("names no control on a closed deletion whose folder is back", () => {
    expect(
      plainText(
        detail("proposal-closed", { change: "deletion", onDisk: true }),
      ),
    ).not.toMatch(/Select/);
  });

  it("names Create a release but no release when nothing is released yet", () => {
    const unreleased = { ...CONTEXT, releasedVersion: null };
    const sentences = CHANGES.map((change) =>
      detailSentence(
        row("pending-release", "not-yet-released", { change }),
        unreleased,
      ),
    );

    for (const sentence of sentences) {
      expect(plainText(sentence)).toContain("Select Create a release");
      expect(machineValues(sentence)).toEqual([]);
    }
  });

  it("names no pull request when new local work has no request yet", () => {
    const sentence = plainText(
      detailSentence(row("pending-proposal", "new-local-work"), CONTEXT),
    );

    expect(sentence).not.toContain("#");
    expect(sentence).toContain("Select Update proposal");
  });

  it("names both of two matching requests", () => {
    const sentence = plainText(
      detail("multiple-pull-requests", {
        requests: [pullRequest(41), pullRequest(44)],
      }),
    );

    expect(sentence).toMatch(/#41 and #44/);
  });

  // The numbers grow without bound, so listing them past two would grow the
  // sentence past the length #840 settled. Every link stays in the row menu.
  it("keeps the sentence one length for three matching requests or more", () => {
    const several = (count: number) =>
      detail("multiple-pull-requests", {
        requests: [41, 44, 47, 50]
          .slice(0, count)
          .map((number) => pullRequest(number)),
      });

    expect(plainText(several(3))).not.toContain("#");
    expect(several(4)).toEqual(several(3));
  });

  // The author compares with the next release, never a git branch (#1731).
  it("names the next release it compared against when no proposal exists", () => {
    const sentence = plainText(
      detailSentence(row("pending-proposal", "not-yet-proposed"), CONTEXT),
    );

    expect(sentence).toContain("the next release");
    expect(sentence).not.toMatch(/branch/);
  });

  it.each([
    ["pending-proposal", "not-yet-proposed", "deletion", []],
    ["pending-proposal", "not-yet-proposed", "addition", []],
    ["pending-proposal", "not-yet-proposed", "edit", []],
    ["pending-release", "not-yet-released", "addition", ["v1.4.0"]],
    ["pending-release", "not-yet-released", "edit", ["v1.4.0"]],
    ["pending-release", "not-yet-released", "rename", []],
    ["pending-release", "not-yet-released", "deletion", ["v1.4.0"]],
  ] as const)(
    "sets only the release apart in %s %s (%s)",
    (stage, status, change, values) => {
      const sentence = detailSentence(
        row(stage, status, { change, previousName: "testing" }),
        CONTEXT,
      );

      expect(machineValues(sentence)).toEqual(values);
    },
  );

  it("keeps every sentence within two sentences of fifteen words", () => {
    for (const status of OWN_STATUSES) {
      for (const change of CHANGES) {
        const text = plainText(detail(status, { change }));
        const clauses = text.split(". ").filter((part) => part !== "");
        expect(clauses.length, text).toBeLessThanOrEqual(2);
        for (const clause of clauses) {
          expect(clause.split(" ").length, clause).toBeLessThanOrEqual(15);
        }
        // F1: every sentence starts capitalised.
        expect(text[0], text).toBe(text[0]?.toUpperCase());
      }
    }
  });

  it("names every control it points to as select {Control}", () => {
    for (const status of OWN_STATUSES) {
      for (const change of CHANGES) {
        expect(
          unselectedControls(detail(status, { change })),
          `${status} ${change}`,
        ).toEqual([]);
      }
    }
  });
});

describe("the detail pane's sentence", () => {
  const pane = (
    status: StageStatus,
    over: Partial<HarnessStageRow> = {},
  ): HarnessStageRow =>
    row("pending-proposal", status, { requests: [request], ...over });
  const byOther = { ...request, author: "mira", byOther: true };

  it.each<[StageStatus, Partial<HarnessStageRow>]>([
    ["not-yet-proposed", { change: "addition", requests: [] }],
    ["not-yet-proposed", { requests: [] }],
    ["not-yet-proposed", { change: "deletion", requests: [] }],
    ["new-local-work", {}],
    ["pull-request-missing", { requests: [] }],
    ["proposal-closed", {}],
    ["proposal-closed", { requests: [byOther] }],
  ])(
    "keeps the Status card's own sentence for a %s row (%o)",
    (status, over) => {
      expect(paneDetailSentence(pane(status, over), CONTEXT)).not.toEqual(
        detailSentence(pane(status, over), CONTEXT),
      );
    },
  );

  it("names View pull request on another contributor's closed deletion, which offers no Propose change", () => {
    const deletion = pane("proposal-closed", {
      change: "deletion",
      requests: [byOther],
    });

    const sentence = plainText(detailSentence(deletion, CONTEXT));

    expect(plainText(paneDetailSentence(deletion, CONTEXT))).toBe(sentence);
    expect(sentence).toMatch(/Select View pull request\.$/);
    expect(sentence).not.toMatch(/Propose change/);
  });

  it("names the numbered link the menu shows when the closed deletion has several requests", () => {
    const deletion = pane("proposal-closed", {
      change: "deletion",
      requests: [
        byOther,
        { ...pullRequest(44), author: "mira", byOther: true },
      ],
    });

    const sentence = plainText(detailSentence(deletion, CONTEXT));

    expect(plainText(paneDetailSentence(deletion, CONTEXT))).toBe(sentence);
    expect(sentence).toMatch(/Select View pull request #45\.$/);
  });

  it.each<[StageStatus, Partial<HarnessStageRow>]>([
    ["changes-requested", {}],
    ["not-yet-proposed", { waitingOn: "mira" }],
    ["proposal-closed", { change: "deletion", onDisk: true }],
    ["pull-request-missing", { type: "categories", name: "Categories" }],
    ["not-yet-released", {}],
  ])("says what the Status card says for a %s row (%o)", (status, over) => {
    expect(paneDetailSentence(pane(status, over), CONTEXT)).toEqual(
      detailSentence(pane(status, over), CONTEXT),
    );
  });
});

describe("the reviewer and cross-stage lines", () => {
  it("omits the reviewer line when nobody is requested", () => {
    expect(
      reviewerLine(row("pending-review", "waiting-for-review")),
    ).toBeNull();
  });

  it("says nothing where membership is unknown", () => {
    expect(
      crossStageLine(
        row("pending-proposal", "new-local-work", { alsoIn: null }),
      ),
    ).toBeNull();
  });

  it("says nothing where the skill sits in one stage alone", () => {
    expect(
      crossStageLine(row("pending-proposal", "new-local-work")),
    ).toBeNull();
  });
});

// Deployed copies only ever come from a release, so local work on a skill the
// default branch already holds has not reached them (#1160).
describe("deployed copies line", () => {
  it("says deployed copies keep the earlier version of a changed skill", () => {
    expect(
      deployedCopiesLine(
        row("pending-proposal", "not-yet-proposed", { remoteTree: "abc" }),
      ),
    ).not.toBeNull();
  });

  it("says it for new local work on a proposal too", () => {
    expect(
      deployedCopiesLine(
        row("pending-proposal", "new-local-work", { remoteTree: "abc" }),
      ),
    ).not.toBeNull();
  });

  it("says nothing for a skill the default branch does not hold", () => {
    expect(
      deployedCopiesLine(
        row("pending-proposal", "not-yet-proposed", { change: "addition" }),
      ),
    ).toBeNull();
  });

  it("says nothing for a local deletion", () => {
    expect(
      deployedCopiesLine(
        row("pending-proposal", "not-yet-proposed", {
          remoteTree: "abc",
          change: "deletion",
        }),
      ),
    ).toBeNull();
  });

  it("says nothing for a prompt, which no target deploys", () => {
    expect(
      deployedCopiesLine(
        row("pending-proposal", "not-yet-proposed", {
          type: "prompt",
          remoteTree: "abc",
        }),
      ),
    ).toBeNull();
  });

  it("says nothing outside Pending proposal", () => {
    expect(
      deployedCopiesLine(
        row("pending-release", "not-yet-released", { remoteTree: "abc" }),
      ),
    ).toBeNull();
  });
});

// A merged change waiting for release is corrected, not withdrawn, when only
// its content is wrong (#1685).
describe("correction line", () => {
  it("states a correction of its own on a Pending release prompt row and skill row", () => {
    const prompt = correctionLine(
      row("pending-release", "not-yet-released", { type: "prompt" }),
    );
    const skill = correctionLine(row("pending-release", "not-yet-released"));

    expect(prompt).not.toBeNull();
    expect(skill).not.toBeNull();
    expect(prompt).not.toEqual(skill);
    expect(skill).toContain("select Import local edits");
  });

  it("says nothing on a deleted prompt, which offers no Edit prompt", () => {
    expect(
      correctionLine(
        row("pending-release", "not-yet-released", {
          type: "prompt",
          change: "deletion",
        }),
      ),
    ).toBeNull();
  });

  it("says nothing on an added skill, which has no deployed copy", () => {
    expect(
      correctionLine(
        row("pending-release", "not-yet-released", { change: "addition" }),
      ),
    ).toBeNull();
  });

  it("says nothing outside Pending release", () => {
    for (const [stage, status] of [
      ["pending-proposal", "not-yet-proposed"],
      ["pending-review", "waiting-for-review"],
    ] as const) {
      for (const type of ["skill", "prompt"] as const) {
        expect(correctionLine(row(stage, status, { type }))).toBeNull();
      }
    }
  });
});

// The Pull request cell's words (#994): the card carries only fields the gh
// adapter already lets cross, so state and review are read off the status.
describe("pull request words", () => {
  const state = (status: StageStatus) =>
    pullRequestState(row("pending-review", status));

  it("reads one state for every open request", () => {
    const open = [
      "waiting-for-review",
      "changes-requested",
      "approved-awaiting-merge",
      "multiple-pull-requests",
      "proposed-by-other",
    ] as const;

    expect(new Set(open.map(state)).size).toBe(1);
  });

  it("reads a draft, a merged and a closed request apart from an open one", () => {
    const states = [
      "draft",
      "waiting-for-review",
      "proposal-merged",
      "proposal-closed",
    ].map((status) => state(status as StageStatus));

    expect(states).not.toContain(null);
    expect(new Set(states).size).toBe(4);
  });

  it("reads no state where no request exists", () => {
    expect(pullRequestState(row("pending-proposal", "new-local-work"))).toBe(
      null,
    );
  });

  it("names the review only where GitHub gave one", () => {
    const review = (status: StageStatus) =>
      reviewWord(row("pending-review", status));

    expect(
      new Set(
        (
          [
            "waiting-for-review",
            "changes-requested",
            "approved-awaiting-merge",
          ] as const
        ).map(review),
      ).size,
    ).toBe(3);
    expect(review("draft")).toBe(null);
  });

  it("lists the requested reviewers, uncapped", () => {
    expect(requestedReviewers(row("pending-review", "draft"))).toBe(null);
  });

  // Unknown membership is never read as "only here".
  it("names no other stage where membership is unknown", () => {
    expect(alsoInWords(row("pending-proposal", "new-local-work"))).toBe("");
    expect(
      alsoInWords(row("pending-proposal", "new-local-work", { alsoIn: null })),
    ).toBe("");
  });
});

describe("harnessCounts", () => {
  it("counts the Pending review and Pending release rows as attention, Pending release as Create a release's gate", () => {
    expect(
      harnessCounts([
        "pending-proposal",
        "pending-review",
        "pending-release",
        "pending-release",
      ]),
    ).toEqual([
      { word: STAGE_NAMES["pending-review"], count: 1, family: "attention" },
      {
        word: STAGE_NAMES["pending-release"],
        count: 2,
        family: "attention",
        gate: true,
      },
    ]);
  });
});

describe("the stage copy catalogue", () => {
  const TYPES = [
    { type: "skill", name: "tdd" },
    {
      type: "prompt",
      name: "pr-review",
      path: ".maestro/prompts/pr-review.md",
      branch: "maestro/prompt.pr-review",
    },
  ] as const;
  const STAGES = Object.keys(STAGE_NAMES) as HarnessStage[];
  const byOther = { ...request, author: "mira", byOther: true };
  const unreleased = { ...CONTEXT, releasedVersion: null };

  const sentences = (
    label: string,
    shown: HarnessStageRow,
    context: StageContext = CONTEXT,
  ): CopyExample[] => {
    const card = detailSentence(shown, context);
    const pane = paneDetailSentence(shown, context);
    return [
      [`Status card · ${label}`, card],
      ...(plainText(pane) === plainText(card)
        ? []
        : [[`Detail pane · ${label}`, pane] as CopyExample]),
    ];
  };

  const stageOf = (status: StageStatus): HarnessStage =>
    status === "not-yet-released"
      ? "pending-release"
      : status === "not-yet-proposed" || status === "new-local-work"
        ? "pending-proposal"
        : "pending-review";

  const ownRows = TYPES.flatMap((item) =>
    OWN_STATUSES.flatMap((status) =>
      CHANGES.flatMap((change) =>
        sentences(
          `${item.type} · ${status} · ${change}`,
          row(stageOf(status), status, {
            ...item,
            change,
            requests: [request],
            previousName: "testing",
          }),
        ),
      ),
    ),
  );

  const specialRows = TYPES.flatMap((item) => {
    const at = (
      status: StageStatus,
      over: Partial<HarnessStageRow>,
    ): HarnessStageRow =>
      row(stageOf(status), status, { ...item, requests: [request], ...over });
    return [
      ...sentences(
        `${item.type} · not-yet-proposed · edit · next release holds a copy`,
        at("not-yet-proposed", { requests: [], remoteTree: "remote-tree" }),
      ),
      ...sentences(
        `${item.type} · new-local-work · no pull request yet`,
        at("new-local-work", { requests: [] }),
      ),
      ...sentences(
        `${item.type} · proposal-closed · edit · another contributor's`,
        at("proposal-closed", { requests: [byOther] }),
      ),
      ...sentences(
        `${item.type} · proposal-closed · deletion · another contributor's`,
        at("proposal-closed", { change: "deletion", requests: [byOther] }),
      ),
      ...sentences(
        `${item.type} · proposal-closed · deletion · another contributor's, two pull requests`,
        at("proposal-closed", {
          change: "deletion",
          requests: [
            byOther,
            { ...pullRequest(44), author: "mira", byOther: true },
          ],
        }),
      ),
      ...sentences(
        `${item.type} · proposal-closed · deletion · back in the clone`,
        at("proposal-closed", { change: "deletion", onDisk: true }),
      ),
      ...sentences(
        `${item.type} · multiple-pull-requests · two`,
        at("multiple-pull-requests", {
          requests: [request, pullRequest(46)],
        }),
      ),
      ...sentences(
        `${item.type} · multiple-pull-requests · three`,
        at("multiple-pull-requests", {
          requests: [request, pullRequest(46), pullRequest(47)],
        }),
      ),
      ...sentences(
        `${item.type} · waiting on another contributor`,
        at("not-yet-proposed", { waitingOn: "octocat" }),
      ),
      ...sentences(
        `${item.type} · proposed-by-other`,
        at("proposed-by-other", {}),
      ),
      ...sentences(
        `${item.type} · not-yet-released · rename · old name unknown`,
        at("not-yet-released", { change: "rename", previousName: null }),
      ),
      ...(["addition", "edit", "deletion"] as const).flatMap((change) =>
        sentences(
          `${item.type} · not-yet-released · ${change} · no release yet`,
          at("not-yet-released", { change }),
          unreleased,
        ),
      ),
    ];
  });

  const list = (status: StageStatus, over: Partial<HarnessStageRow> = {}) =>
    row(stageOf(status), status, {
      type: "categories",
      name: "Categories",
      requests: [request],
      ...over,
    });

  const listRows: CopyExample[] = [
    ...(
      ["changes-requested", "pull-request-missing", "proposal-closed"] as const
    ).flatMap((status) => sentences(`categories · ${status}`, list(status))),
    ...sentences(
      "categories · proposal-closed · another contributor's",
      list("proposal-closed", { requests: [byOther] }),
    ),
    ...sentences(
      "categories · proposed-by-other",
      list("proposed-by-other", { waitingOn: "mira" }),
    ),
    ...(["addition", "edit", "deletion"] as const).flatMap((change) => [
      ...sentences(
        `categories · not-yet-released · ${change}`,
        list("not-yet-released", { change }),
      ),
      ...sentences(
        `categories · not-yet-released · ${change} · no release yet`,
        list("not-yet-released", { change }),
        unreleased,
      ),
    ]),
  ];

  const CATALOGUE: readonly CopyExample[] = [
    ...STAGES.map(
      (stage): CopyExample => [`Stage name · ${stage}`, STAGE_NAMES[stage]],
    ),
    ["All released", ALL_RELEASED],
    ["Empty Harness title", JOURNEY_EMPTY.title],
    ["Empty Harness body", JOURNEY_EMPTY.body],
    ...ALL_STATUSES.map(
      (status): CopyExample => [
        `Status · ${status}`,
        statusReading(row(stageOf(status), status)).word,
      ],
    ),
    [
      "Status · waiting on a named contributor",
      statusReading(
        row("pending-proposal", "not-yet-proposed", {
          waitingOn: "octocat",
        }),
      ).word,
    ],
    ...[...TYPES, { type: "categories", name: "Categories" } as const].flatMap(
      (item) =>
        CHANGES.map(
          (change): CopyExample => [
            `Change sentence · ${item.type} · ${change}`,
            changeSentence(
              row("pending-review", "waiting-for-review", {
                ...item,
                change,
                previousName: "testing",
              }),
              CONTEXT,
            ),
          ],
        ),
    ),
    [
      "Change sentence · skill · rename · old name unknown",
      changeSentence(
        row("pending-review", "waiting-for-review", { change: "rename" }),
        CONTEXT,
      ),
    ],
    ...ownRows,
    ...specialRows,
    ...listRows,
    ["Select all rows", SELECT_PRIMITIVES],
    ...STAGES.map(
      (stage): CopyExample => [
        `Select all under · ${stage}`,
        selectAllUnder(stage),
      ],
    ),
    ...TYPES.map(
      (item): CopyExample => [
        `Select a row · ${item.type}`,
        selectRowLabel(item),
      ],
    ),
    [
      "Row not selectable · waiting on another contributor",
      selectionBlock(
        row("pending-proposal", "not-yet-proposed", {
          waitingOn: "octocat",
          requests: [request],
        }),
      ) ?? "",
    ],
    [
      "Reviewer line",
      reviewerLine(
        row("pending-review", "waiting-for-review", {
          reviewers: [
            { kind: "user", login: "octocat" },
            { kind: "team", slug: "acme/reviewers" },
          ],
        }),
      ) ?? "",
    ],
    ...Object.entries(PULL_REQUEST_CARD).map(
      ([fact, word]): CopyExample => [`Pull request card · ${fact}`, word],
    ),
    ...ALL_STATUSES.flatMap((status): CopyExample[] => {
      const state = pullRequestState(row("pending-review", status));
      const review = reviewWord(row("pending-review", status));
      return [
        ...(state === null
          ? []
          : [[`Pull request state · ${status}`, state] as CopyExample]),
        ...(review === null
          ? []
          : [[`Review · ${status}`, review] as CopyExample]),
      ];
    }),
    [
      "Deployed copies line",
      deployedCopiesLine(row("pending-proposal", "not-yet-proposed")) ?? "",
    ],
    ...TYPES.map(
      (item): CopyExample => [
        `Correction line · ${item.type}`,
        correctionLine(row("pending-release", "not-yet-released", item)) ?? "",
      ],
    ),
    [
      "Also in · one stage",
      crossStageLine(
        row("pending-review", "waiting-for-review", {
          alsoIn: ["pending-proposal"],
        }),
      ) ?? "",
    ],
    [
      "Also in · two stages",
      crossStageLine(
        row("pending-review", "waiting-for-review", {
          alsoIn: ["pending-proposal", "pending-release"],
        }),
      ) ?? "",
    ],
  ];

  it("renders every variant as its catalogue lists it", async () => {
    await expectCopyCatalogue(CATALOGUE);
  });
});
