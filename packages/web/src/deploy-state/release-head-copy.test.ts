import type { PendingOperation, ReleaseHead } from "@maestro/core";
import { describe, expect, it } from "vitest";
import { type CopyExample, expectCopyCatalogue } from "../copy-catalogue";
import { machineValues, unselectedControls } from "../test-utils";
import { plainText } from "../ui/phrase";
import * as releaseHeadCopy from "./release-head-copy";
import {
  behindCardLine,
  behindLine,
  changedFact,
  comparedFact,
  copyChipText,
  extraFilesFact,
  globalBehindLine,
  LATEST_RELEASE_UNKNOWN,
  ON_LATEST_RELEASE,
  pinnedTagsLine,
  RELEASE_NOT_ADOPTED,
  RETRY_LABELS,
  UNFINISHED_REASONS,
  unfinishedOperationNotice,
} from "./release-head-copy";

const NOW = new Date("2026-09-12T10:00:00.000Z");

const head = (over: Partial<ReleaseHead> = {}): ReleaseHead => ({
  release: "v0.3.2",
  latestRelease: "v0.3.4",
  changed: 2,
  selected: 5,
  comparedAt: "2026-09-12T09:59:30.000Z",
  ...over,
});

const KINDS: PendingOperation["kind"][] = ["deploy", "remove", "update"];

const unfinished = (kind: PendingOperation["kind"]) =>
  unfinishedOperationNotice({ kind, release: "v0.3.4", desired: ["tdd"] }, []);

const BEHIND_PANE_CASES = [
  ["no skill changed", { changed: 0 }],
  ["changes not read", { changed: null }],
  ["latest release not read", { latestRelease: null }],
] as const satisfies readonly [string, Partial<ReleaseHead>][];

const BEHIND_CASES = [
  ["many skills changed", {}],
  ["one skill changed", { changed: 1 }],
  ...BEHIND_PANE_CASES,
] as const;

const COPY_CHIPS = [
  "local-edits",
  "edits-in-harness",
  "hand-made-folder",
  "unverified",
] as const;

const CATALOGUE: readonly CopyExample[] = [
  ...BEHIND_PANE_CASES.map(
    ([label, over]): CopyExample => [
      `Behind line · ${label}`,
      behindLine(head(over)) ?? "",
    ],
  ),
  ...BEHIND_CASES.map(
    ([label, over]): CopyExample => [
      `Behind hover card line · ${label}`,
      behindCardLine(head(over)),
    ],
  ),
  ["Global behind line", globalBehindLine(UNFINISHED_REASONS.deploy, head())],
  ["On the latest release", ON_LATEST_RELEASE],
  ["Latest release unknown", LATEST_RELEASE_UNKNOWN],
  [
    "Pinned tags · one release",
    pinnedTagsLine([{ release: "v0.3.1", skills: 1 }]),
  ],
  [
    "Pinned tags · two releases",
    pinnedTagsLine([
      { release: "v0.3.1", skills: 2 },
      { release: "v0.3.2", skills: 1 },
    ]),
  ],
  ["Release not adopted", RELEASE_NOT_ADOPTED],
  ...KINDS.map((kind): CopyExample => [`Retry · ${kind}`, RETRY_LABELS[kind]]),
  ...KINDS.map(
    (kind): CopyExample => [
      `Unfinished reason · ${kind}`,
      UNFINISHED_REASONS[kind],
    ],
  ),
  ...KINDS.map(
    (kind): CopyExample => [
      `Unfinished operation notice · ${kind}`,
      unfinishedOperationNotice(
        { kind, release: "v0.3.4", desired: ["tdd", "review"] },
        [{ type: "skill", name: "tdd", version: "v0.3.4" }],
      ),
    ],
  ),
  [
    "Unfinished operation notice · update · no skills named",
    unfinishedOperationNotice({ kind: "update", release: "v0.3.4" }),
  ],
  ["Extra files fact · one", extraFilesFact(1)],
  ["Extra files fact · many", extraFilesFact(3)],
  ["Changed fact", changedFact(head()) ?? ""],
  ["Changed fact · not read", changedFact(head({ changed: null })) ?? ""],
  ["Compared fact", comparedFact(head(), NOW)],
  ["Compared fact · never read", comparedFact(head({ comparedAt: null }), NOW)],
  ...COPY_CHIPS.flatMap((copy): CopyExample[] => [
    [`Copy chip · ${copy}`, copyChipText(copy).label],
    [`Copy chip hint · ${copy}`, copyChipText(copy).hint],
  ]),
];

describe("Release copy", () => {
  it("renders every variant as its catalogue lists it", async () => {
    await expectCopyCatalogue(CATALOGUE);
  });
});

describe("Release copy that names a control", () => {
  const sentences = Object.entries(releaseHeadCopy).flatMap(
    ([name, value]): [string, string][] =>
      typeof value === "string" ? [[name, value]] : [],
  );

  it.each(sentences)(
    "names every control in %s as select {Control}",
    (_name, text) => {
      expect(unselectedControls(text)).toEqual([]);
    },
  );
});

describe("behindLine", () => {
  const line = (over: Partial<ReleaseHead>) =>
    plainText(behindLine(head(over)) ?? "");

  it.each([1, 2])(
    "says nothing where the newer release changed %i skills, which the facts state",
    (changed) => {
      expect(behindLine(head({ changed }))).toBeNull();
    },
  );

  it("says a newer release changed none of the skills rather than counting zero", () => {
    expect(line({ changed: 0 })).toMatch(/\S/);
    expect(line({ changed: 0 })).not.toMatch(/\b0 of\b/);
  });

  it("names no control while the latest release is unknown", () => {
    expect(line({ latestRelease: null })).not.toMatch(/Select/);
  });
});

describe("an unfinished operation", () => {
  it.each(KINDS)("warns of an unfinished %s", (kind) => {
    expect(unfinished(kind).level).toBe("warning");
  });

  it.each(["deploy", "remove"] as const)(
    "opens on what the %s left",
    (kind) => {
      expect(
        plainText(unfinished(kind).message).startsWith(
          UNFINISHED_REASONS[kind],
        ),
      ).toBe(true);
    },
  );

  it("names only the retry of an update, whose heading says the rest", () => {
    expect(plainText(unfinished("update").message)).toMatch(/^Select /);
  });

  // The hover card states the reason alone; the pane adds the retry.
  it("states what each operation left without its retry", () => {
    for (const kind of KINDS) {
      expect(UNFINISHED_REASONS[kind], kind).not.toMatch(/Select|Retry/);
    }
    expect(new Set(Object.values(UNFINISHED_REASONS)).size).toBe(KINDS.length);
  });
});

describe("the pane's facts", () => {
  it("counts the changed skills without naming them", () => {
    expect(changedFact(head({ changedSkills: ["tdd", "grill"] }))).toBe(
      changedFact(head()),
    );
  });

  it("states no changed count on the latest release", () => {
    expect(changedFact(head({ release: "v0.3.4", changed: 0 }))).toBeNull();
  });

  it("says the count could not be read, never a zero, while the latest release is unknown", () => {
    expect(changedFact(head({ latestRelease: null, changed: null }))).toBe(
      changedFact(head({ changed: null })),
    );
  });

  it("reads a read time that is not a moment as never read", () => {
    expect(comparedFact(head({ comparedAt: "yesterday" }), NOW)).toBe(
      comparedFact(head({ comparedAt: null }), NOW),
    );
  });
});

describe("a release in these sentences", () => {
  it("is set apart in the behind line", () => {
    const values = (over: Partial<ReleaseHead>) =>
      machineValues(behindLine(head(over)) ?? "");
    const latest = ["v0.3.4"];
    expect(values({ changed: 0 })).toEqual(latest);
    expect(values({ changed: null })).toEqual(latest);
    expect(values({ release: "v0.3.4", changed: 0 })).toEqual(latest);
  });

  it("is set apart in the pinned tags line", () => {
    expect(
      machineValues(
        pinnedTagsLine([
          { release: "v0.3.1", skills: 2 },
          { release: "v0.3.2", skills: 1 },
        ]),
      ),
    ).toEqual(["v0.3.1", "v0.3.2"]);
  });

  it("is set apart in an unfinished deploy and update", () => {
    expect(machineValues(unfinished("deploy").message)).toEqual(["v0.3.4"]);
    expect(machineValues(unfinished("update").detail ?? "")).toEqual([
      "v0.3.4",
    ]);
  });
});
