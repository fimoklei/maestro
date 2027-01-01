import type { HarnessPrimitiveType } from "@maestro/core";
import { describe, expect, it } from "vitest";
import { type CopyExample, expectCopyCatalogue } from "../copy-catalogue";
import { machineValues, readNotice, unselectedControls } from "../test-utils";
import type { NoticeContent } from "../ui/notice";
import { plainText } from "../ui/phrase";
import { localEditsProblem } from "./import-notice-copy";
import { localDeletionNotice } from "./local-deletion-copy";
import {
  CONCURRENT_CHANGE_NOTICE,
  deletionNotice,
  discardNotice,
  harnessStateNotice,
  NOTHING_TO_RELEASE,
  promoteNotice,
  proposalNotice,
  publishReleaseNotice,
  refreshNotice,
  releasePlanNotice,
  releasePublishedNotice,
  restoredNotice,
  restoreNotice,
  STALE_NEXT_RELEASE,
  stageReadNotice,
  staleStatusNotice,
} from "./notice-copy";
import {
  openProposalCause,
  releaseWithdrawalNotice,
} from "./release-withdrawal-notice-copy";
import {
  DELETE_LOCAL_CODES,
  DISCARD_CHANGE_CODES,
  HARNESS_STATE_CODES,
  LOCAL_EDITS_REFUSALS,
  PROMOTE_CODES,
  PROMOTE_DELETION_CODES,
  PROPOSAL_ACTION_CODES,
  PUBLISH_RELEASE_CODES,
  RELEASE_PLAN_CODES,
  RESTORE_CODES,
  refusal,
  refusalExamples,
  UNKNOWN_CODE,
  WITHDRAW_CODES,
  WITHDRAW_FROM_RELEASE_CODES,
} from "./server-codes-fixture";
import { withdrawNotice } from "./withdraw-notice-copy";

// Contract tests: the words live once, in the copy module and the flow test
// that renders them. These prove the rules every row keeps.

type Surface = {
  name: string;
  read: (error: unknown) => NoticeContent | null;
  codes: readonly string[];
  // Codes that refuse nothing: the folder is right, there is just nothing in
  // it to carry back (#733).
  info?: readonly string[];
};

const TYPES: readonly HarnessPrimitiveType[] = ["skill", "prompt"];

// One surface per type: each type's notices keep every rule below.
const byType = (
  name: string,
  read: (error: unknown, type: HarnessPrimitiveType) => NoticeContent | null,
  surfaceCodes: readonly string[],
): Surface[] =>
  TYPES.map((type) => ({
    name: `${name} for ${type}`,
    read: (error: unknown) => read(error, type),
    codes: surfaceCodes,
  }));

const SURFACES: Surface[] = [
  {
    name: "harnessStateNotice",
    read: harnessStateNotice,
    codes: HARNESS_STATE_CODES,
  },
  { name: "refreshNotice", read: refreshNotice, codes: HARNESS_STATE_CODES },
  {
    name: "releasePlanNotice",
    read: releasePlanNotice,
    codes: RELEASE_PLAN_CODES,
  },
  {
    name: "publishReleaseNotice",
    read: publishReleaseNotice,
    codes: PUBLISH_RELEASE_CODES,
  },
  ...byType("promoteNotice", promoteNotice, PROMOTE_CODES),
  ...byType("deletionNotice", deletionNotice, PROMOTE_DELETION_CODES),
  ...(
    [
      ["harness", "skill"],
      ["skills", "skill"],
      ["harness", "prompt"],
      ["prompts", "prompt"],
    ] as const
  ).map(([screen, type]) => ({
    name: `localDeletionNotice on ${screen} for ${type}`,
    read: (error: unknown) =>
      localDeletionNotice(error, { type, name: "tdd", screen }),
    codes: DELETE_LOCAL_CODES,
  })),
  {
    name: "proposalNotice",
    read: proposalNotice,
    codes: PROPOSAL_ACTION_CODES,
  },
  ...byType("restoreNotice", restoreNotice, RESTORE_CODES),
  ...byType(
    "withdrawNotice",
    (error, type) =>
      withdrawNotice(error, {
        type,
        name: "tdd",
        branch: "maestro/tdd",
        number: 45,
      }),
    WITHDRAW_CODES,
  ),
  ...byType(
    "discardNotice",
    (error, type) => discardNotice(error, { type, name: "tdd" }),
    DISCARD_CHANGE_CODES,
  ),
  ...byType(
    "releaseWithdrawalNotice",
    (error, type) =>
      releaseWithdrawalNotice(error, {
        type,
        name: "tdd",
        openRequests: null,
        openByOther: false,
      }),
    WITHDRAW_FROM_RELEASE_CODES,
  ),
];

const NOTICE_COPY_SURFACES = SURFACES.filter(
  ({ name }) =>
    !/^(localDeletionNotice|withdrawNotice|releaseWithdrawalNotice)/.test(name),
);

const noop = () => {};
const READ_AT = "2026-08-03T11:56:00.000Z";
const RELEASE_READ = { known: true, version: "v1.4.0" } as const;

const CATALOGUE: readonly CopyExample[] = [
  ["Nothing to release", NOTHING_TO_RELEASE],
  ["Next release changed", STALE_NEXT_RELEASE],
  ...NOTICE_COPY_SURFACES.flatMap(({ name, read, codes }) =>
    refusalExamples(name, read, codes),
  ),
  ["Concurrent change", CONCURRENT_CHANGE_NOTICE],
  ...(["offline", "fetch-failed"] as const).map(
    (outcome): CopyExample => [
      `Status out of date · ${outcome}`,
      staleStatusNotice(
        {
          freshness: { outcome, lastFetchedAt: READ_AT },
          latestRelease: RELEASE_READ,
        },
        noop,
      ) ?? "",
    ],
  ),
  ...(["unavailable", "unknown"] as const).map(
    (outcome): CopyExample => [
      `Stage not read · ${outcome}`,
      stageReadNotice({ outcome }, "Read 5 minutes ago", noop) ?? "",
    ],
  ),
  [
    "Release published, Inventory not read",
    releasePublishedNotice("v1.5.0", noop),
  ],
  ...TYPES.flatMap((type) =>
    [true, false].map(
      (hasRequest): CopyExample => [
        `Restored, status out of date · ${type} · ${hasRequest ? "proposal open" : "no proposal"}`,
        restoredNotice(type, hasRequest, noop),
      ],
    ),
  ),
];

describe("notice copy catalogue", () => {
  it("renders every variant as its catalogue lists it", async () => {
    await expectCopyCatalogue(CATALOGUE);
  });
});

const surface = (name: string) => {
  const found = SURFACES.find((each) => each.name === name);
  if (found === undefined) throw new Error(`No surface ${name}`);
  return found;
};

// Every notice a surface can show: one per code, then its fallback.
const noticesOf = ({ read, codes }: Surface) =>
  [...codes, UNKNOWN_CODE].map(
    (code) => [code, readNotice(read(refusal(code)))] as const,
  );

const wordsOf = (notice: ReturnType<typeof readNotice<NoticeContent>>) =>
  `${notice?.label} ${notice?.message} ${notice?.detail ?? ""}`;

describe.each(SURFACES)("$name", (each) => {
  const fallback = readNotice(each.read(refusal(UNKNOWN_CODE)));

  it("has its own notice for every server code", () => {
    for (const code of each.codes) {
      expect(readNotice(each.read(refusal(code))), code).not.toEqual(fallback);
    }
  });

  it("states a server failure no row covers as an error", () => {
    expect(fallback?.level).toBe("error");
    expect(fallback?.message).toMatch(/The Maestro server didn't respond/);
  });

  it("states every refusal as an error", () => {
    for (const [code, notice] of noticesOf(each)) {
      const level = each.info?.includes(code) ? "info" : "error";
      expect(notice?.level, code).toBe(level);
    }
  });

  it("names every control it points to as select {Control}", () => {
    for (const [code, notice] of noticesOf(each)) {
      expect(unselectedControls(notice?.message ?? ""), code).toEqual([]);
      expect(unselectedControls(notice?.detail ?? ""), code).toEqual([]);
    }
  });

  it("shows nothing without an error", () => {
    expect(each.read(null)).toBeNull();
  });
});

describe("the fallbacks", () => {
  // One fallback per surface: each failure costs something different (#688).
  it("state a different cost on every surface", () => {
    const messages = SURFACES.filter(
      ({ name }) =>
        !name.endsWith(" for prompt") &&
        name !== "localDeletionNotice on skills for skill",
    ).map(({ read }) => readNotice(read(refusal(UNKNOWN_CODE)))?.message);

    expect(new Set(messages).size).toBe(messages.length);
  });
});

describe("a refusal that left the working tree as it was", () => {
  // Every sentence opens by saying so (#915).
  it.each(
    TYPES.flatMap((type) => [
      [`restoreNotice for ${type}`, "Nothing was restored."],
      [`discardNotice for ${type}`, "Nothing was discarded."],
      [`releaseWithdrawalNotice for ${type}`, "Nothing was withdrawn."],
    ]),
  )("%s opens every sentence with %j", (name, opening) => {
    const beforeThePush = ["git-identity-missing", "commit-failed"];
    for (const [code, notice] of noticesOf(surface(name))) {
      const expected = beforeThePush.includes(code)
        ? "Nothing was pushed."
        : opening;
      expect(notice?.message.startsWith(`${expected} `), code).toBe(true);
    }
  });
});

describe("the refused skill", () => {
  it.each(
    TYPES.flatMap((type) => [
      [`discardNotice for ${type}`, ["already-proposed", "nothing-to-discard"]],
      [`releaseWithdrawalNotice for ${type}`, ["not-pending-release"]],
      [
        `localDeletionNotice on harness for ${type}`,
        ["already-gone", "confirmation-stale"],
      ],
    ]),
  )("%s names it where the detail speaks of it", (name, named) => {
    for (const code of named) {
      expect(surface(name).read(refusal(code))?.detail, code).toSatisfy(
        (detail: NoticeContent["detail"]) =>
          detail !== undefined && plainText(detail).includes("tdd"),
      );
    }
  });
});

describe("Delete skill on each screen", () => {
  // Each screen names its own control that shows the skill as it is now.
  it("sends a folder already gone to that screen's way back", () => {
    const gone = (screen: "harness" | "skills") =>
      localDeletionNotice(refusal("already-gone"), {
        type: "skill",
        name: "tdd",
        screen,
      })?.message;

    expect(gone("harness")).not.toEqual(gone("skills"));
  });
});

describe("the deletion vocabulary", () => {
  it("never calls a Harness deletion a removal", () => {
    for (const type of TYPES) {
      for (const [code, notice] of noticesOf(
        surface(`deletionNotice for ${type}`),
      )) {
        expect(wordsOf(notice), code).not.toMatch(/remov/i);
      }
    }
  });
});

describe("proposalNotice", () => {
  // Create, reopen and withdraw share one table, so no row names one action's
  // button.
  it("names none of the actions that share it", () => {
    for (const [code, notice] of noticesOf(surface("proposalNotice"))) {
      expect(wordsOf(notice), code).not.toMatch(
        /Create pull request|Reopen proposal|Withdraw proposal/,
      );
    }
  });
});

describe("CONCURRENT_CHANGE_NOTICE", () => {
  // A way through, not a cost: pulling the teammate's change is the only way
  // (#465).
  it("carries the promote refusal's words at info level", () => {
    expect(CONCURRENT_CHANGE_NOTICE).toEqual({
      ...promoteNotice(refusal("concurrent-change"), "skill"),
      level: "info",
    });
  });
});

describe("staleStatusNotice", () => {
  const retry = () => {};
  const READ_AT = "2026-08-03T11:56:00.000Z";
  const stale = (outcome: "offline" | "fetch-failed") =>
    staleStatusNotice(
      {
        freshness: { outcome, lastFetchedAt: READ_AT },
        latestRelease: RELEASE_READ,
      },
      retry,
    );

  it("warns, with Re-read Harness as its action, when a fetch failed over an earlier read", () => {
    expect(stale("fetch-failed")).toMatchObject({
      level: "warning",
      action: { label: "Re-read Harness", onClick: retry },
    });
  });

  it("names being offline as a different cause from a fetch with no answer", () => {
    expect(stale("offline")?.detail).not.toEqual(stale("fetch-failed")?.detail);
    expect(stale("offline")).toEqual({
      ...stale("fetch-failed"),
      detail: stale("offline")?.detail,
    });
  });

  it("says the rows are from the last read where the clone holds releases Maestro has no read time for", () => {
    expect(
      staleStatusNotice(
        {
          freshness: { outcome: "offline", lastFetchedAt: null },
          latestRelease: RELEASE_READ,
        },
        retry,
      )?.label,
    ).toBe("Status out of date");
  });

  it("shows nothing where no read has ever succeeded", () => {
    // Nothing is out of date yet: the stage labels carry that state instead.
    expect(
      staleStatusNotice(
        {
          freshness: { outcome: "offline", lastFetchedAt: null },
          latestRelease: { known: false },
        },
        retry,
      ),
    ).toBeNull();
  });

  it("shows nothing while the last fetch answered", () => {
    expect(
      staleStatusNotice(
        {
          freshness: { outcome: "fetched", lastFetchedAt: READ_AT },
          latestRelease: RELEASE_READ,
        },
        retry,
      ),
    ).toBeNull();
    expect(
      staleStatusNotice(
        {
          freshness: { outcome: null, lastFetchedAt: null },
          latestRelease: { known: false },
        },
        retry,
      ),
    ).toBeNull();
  });
});

describe("stageReadNotice", () => {
  const retry = () => {};

  it.each([
    ["unavailable", "review-unavailable"],
    ["unknown", "review-unknown"],
  ] as const)(
    "warns about a stage read %s in the words of %s",
    (outcome, code) => {
      const cause = proposalNotice(refusal(code));

      expect(stageReadNotice({ outcome }, "Stage label", retry)).toEqual({
        level: "warning",
        label: "Stage label",
        message: cause?.message,
        detail: cause?.detail,
        action: { label: "Re-read Harness", onClick: retry },
      });
    },
  );

  it("shows nothing for a stage that was read", () => {
    expect(
      stageReadNotice({ outcome: "read", rows: [] }, "Read just now", retry),
    ).toBeNull();
  });
});

describe("releasePublishedNotice", () => {
  const reread = () => {};

  // A full publish is a toast; only the half outcome stays in the band, because
  // it needs an action. The tag is atomic, so only the Inventory read fails (#849).
  it("warns with Re-read Skills as its action", () => {
    expect(releasePublishedNotice("v1.5.0", reread)).toMatchObject({
      level: "warning",
      action: { label: "Re-read Skills", onClick: reread },
    });
  });

  it("sets the tag apart", () => {
    const notice = releasePublishedNotice("v1.5.0", reread);

    expect(machineValues(notice.message)).toEqual(["v1.5.0"]);
  });
});

describe("restoredNotice", () => {
  const retry = () => {};

  // A full restore is a toast; only a status the cockpit could not read again
  // stays in the band, with the way back to it (#915).
  it("warns with Re-read Harness as its action", () => {
    expect(restoredNotice("skill", false, retry)).toMatchObject({
      level: "warning",
      action: { label: "Re-read Harness", onClick: retry },
    });
  });

  it("says something different where a proposal is open", () => {
    const withRequest = restoredNotice("skill", true, retry);
    const without = restoredNotice("skill", false, retry);

    expect(withRequest.detail).not.toEqual(without.detail);
    expect(withRequest).toEqual({ ...without, detail: withRequest.detail });
  });
});

describe("localEditsProblem", () => {
  const problems = LOCAL_EDITS_REFUSALS.map((refusal) => ({
    refusal,
    ...localEditsProblem(refusal),
  }));

  it("states every refusal under a heading of its own, in whole sentences", () => {
    const headings = problems.map(({ label }) => label);

    expect(headings).not.toContain("");
    expect(new Set(headings).size).toBe(headings.length);
    for (const { refusal, message, detail, wholeRun } of problems) {
      for (const each of [message, detail, wholeRun]) {
        if (each !== undefined) {
          expect(plainText(each), refusal).toMatch(/\.$/);
        }
      }
    }
  });

  it("keeps what holds for the whole run out of the words a row shows", () => {
    for (const { refusal, label, message, detail } of problems) {
      expect(
        [label, message, detail ?? ""].map(plainText).join(" "),
        refusal,
      ).not.toMatch(/nothing was|wasn't imported/i);
    }
  });

  it("names every control it points to as select {Control}", () => {
    for (const { refusal, message, detail } of problems) {
      expect(
        [message, detail ?? ""].flatMap((each) =>
          unselectedControls(plainText(each)),
        ),
        refusal,
      ).toEqual([]);
    }
  });
});

describe("a prompt's notices", () => {
  const promptSurfaces = SURFACES.filter(({ name }) =>
    name.endsWith(" for prompt"),
  );

  // A prompt is one file: no sentence may send its reader to a skill or to a
  // folder of its own (#1590).
  it.each(promptSurfaces.map(({ name }) => [name]))(
    "%s never says skill, and no folder but the Harness or prompts folder",
    (name) => {
      for (const [code, notice] of noticesOf(surface(name))) {
        expect(wordsOf(notice), code).not.toMatch(
          /skill|(?<!prompts |Harness )folder/i,
        );
      }
    },
  );
});

describe("a read that failed", () => {
  it("names the Harness, GitHub and the release plan apart where the server didn't respond", () => {
    const offline = new TypeError("offline");
    const labels = [
      harnessStateNotice(offline)?.label,
      refreshNotice(offline)?.label,
      releasePlanNotice(offline)?.label,
    ];
    expect(new Set(labels).size).toBe(labels.length);
  });
});

describe("withdrawal notices without an open pull request (#1639)", () => {
  const notice = (error: string) =>
    readNotice(
      withdrawNotice(refusal(error), {
        type: "skill",
        name: "tdd",
        branch: "maestro/tdd",
        number: null,
      }),
    );

  it("names no pull request where a step failed", () => {
    for (const code of [
      "replace-failed",
      "branch-delete-failed",
      "branch-by-other",
      "commit-email-missing",
      "branch-authors-unknown",
    ]) {
      expect(wordsOf(notice(code)), code).not.toMatch(/#\d/);
    }
  });

  it("states only GitHub's refusal when the categories pull request stays open", () => {
    const categories = readNotice(
      withdrawNotice(refusal("close-failed"), {
        type: "categories",
        name: "Categories",
        branch: "maestro/list.categories",
        number: 45,
      }),
    )?.detail;
    const skill = notice("close-failed")?.detail;
    expect(categories).not.toEqual(skill);
    expect(skill?.endsWith(` ${categories}`)).toBe(true);
  });
});

describe("Withdraw from release while a proposal is open", () => {
  const open = (
    type: "skill" | "prompt" | "categories",
    openRequests: number[] | null,
    openByOther = false,
  ) => ({ type, openRequests, openByOther });

  it("states no cause while no pull request is open", () => {
    expect(openProposalCause(open("skill", []))).toBeNull();
  });

  it("asks the same of a prompt as of a skill", () => {
    for (const [requests, byOther] of [
      [[46], true],
      [[46, 47], true],
      [[46], false],
    ] as const) {
      expect(openProposalCause(open("prompt", [...requests], byOther))).toBe(
        openProposalCause(open("skill", [...requests], byOther)),
      );
    }
  });

  // Withdraw proposal closes one categories pull request, never several.
  it("offers Withdraw proposal on one own categories pull request, never on several", () => {
    expect(openProposalCause(open("categories", [45]))).toBe(
      openProposalCause(open("skill", [45])),
    );
    expect(openProposalCause(open("categories", [45, 46]))).not.toBe(
      openProposalCause(open("skill", [45, 46])),
    );
  });

  it.each([
    ["pull requests not read", open("skill", null)],
    ["own pull requests", open("skill", [45, 52])],
    ["another contributor's pull request", open("prompt", [46], true)],
  ])("refuses a withdrawal with the blocked cause (%s)", (_, item) => {
    const read = readNotice(
      releaseWithdrawalNotice(refusal("proposal-open"), {
        ...item,
        name: "review",
      }),
    );
    expect(read?.level).toBe("error");
    expect(read?.message).toContain(openProposalCause(item));
  });
});

describe("Withdraw from release refused on GitHub (#1729)", () => {
  it("states clone-not-current for the categories list as for a skill", () => {
    const read = (type: "skill" | "categories") =>
      readNotice(
        releaseWithdrawalNotice(refusal("clone-not-current"), {
          type,
          name: type === "skill" ? "tdd" : "Categories",
          openRequests: [],
          openByOther: false,
        }),
      );
    expect(read("categories")).toEqual(read("skill"));
  });
});

// The author confirms against the next release, never a branch (#1731).
describe("a confirmation the next release outran", () => {
  it("says the same on Delete skill and on Discard change", () => {
    const deleting = readNotice(
      deletionNotice(refusal("confirmation-stale"), "skill"),
    );
    const discarding = readNotice(
      discardNotice(refusal("confirmation-stale"), {
        type: "skill",
        name: "tdd",
      }),
    );
    expect(deleting?.detail).toBeDefined();
    expect(deleting?.detail).toEqual(discarding?.detail);
  });
});
