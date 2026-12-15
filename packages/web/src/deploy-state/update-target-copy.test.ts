import { describe, expect, it } from "vitest";
import { type CopyExample, expectCopyCatalogue } from "../copy-catalogue";
import { machineValues, unselectedControls } from "../test-utils";
import * as updateTargetCopy from "./update-target-copy";
import {
  ADDED_BY_THIS_DEPLOY,
  CHANGED,
  CHECK_EVERY_BOX,
  type ConsentKind,
  consentLabel,
  consentPlace,
  consentRowName,
  consentSentence,
  DISCARD_LOCAL_EDITS,
  KEEP_WORK_BY_IMPORTING,
  LOADING_PREVIEW,
  NEW_IN_THIS_RELEASE,
  NO_CONTENT_CHANGES,
  NOT_ADDED,
  outcomeDetail,
  outcomeHeading,
  REMOVED_BY_THIS_RELEASE,
  RETRY_UPDATE,
  RETRY_UPDATE_STEP,
  UNCHANGED,
  type UnlandedState,
  UPDATE_AGAIN,
  UPDATE_INCOMPLETE,
  UPDATE_INCOMPLETE_REASON,
  UPDATE_INCOMPLETE_SENTENCE,
  updateDescription,
  updateDialogTitle,
} from "./update-target-copy";

const RELEASES = { from: "v0.3.2", to: "v0.3.4" };
const COUNTS = { changed: 2, removed: 1, unchanged: 3 };

type DescriptionInput = Parameters<typeof updateDescription>[0];

const description = (over: Partial<DescriptionInput> = {}) =>
  updateDescription({
    counts: COUNTS,
    ...RELEASES,
    writesTo: null,
    notDetected: [],
    becomesEmpty: false,
    ...over,
  });

const DESCRIPTIONS: readonly [string, Partial<DescriptionInput>][] = [
  ["updates and removes, on a repository", {}],
  [
    "Global writes two folders",
    { writesTo: ["~/.claude/skills", "~/.agents/skills"] },
  ],
  ["Global writes one folder", { writesTo: ["~/.claude/skills"] }],
  ["Global writes no folder", { writesTo: [] }],
  [
    "one tool not detected",
    { writesTo: ["~/.claude/skills"], notDetected: ["Codex"] },
  ],
  [
    "two tools not detected",
    { writesTo: ["~/.claude/skills"], notDetected: ["Codex", "Cursor"] },
  ],
  [
    "no folder written, one tool not detected",
    { writesTo: [], notDetected: ["Codex"] },
  ],
  [
    "target becomes empty",
    {
      counts: { changed: 0, removed: 3, unchanged: 0 },
      writesTo: ["~/.claude/skills"],
      notDetected: ["Codex"],
      becomesEmpty: true,
    },
  ],
  ["removes one skill", { counts: { changed: 0, removed: 1, unchanged: 4 } }],
  [
    "removes several skills",
    { counts: { changed: 0, removed: 3, unchanged: 0 } },
  ],
  ["updates one skill", { counts: { changed: 1, removed: 0, unchanged: 0 } }],
  [
    "updates several skills",
    { counts: { changed: 12, removed: 0, unchanged: 1 } },
  ],
  ["moves only", { counts: { changed: 0, removed: 0, unchanged: 5 } }],
];

const CONSENTS: readonly ConsentKind[] = ["discard", "unverified"];

const UNLANDED: readonly UnlandedState[] = [
  "not-updated",
  "missing",
  "not-removed",
  "not-confirmed",
];

const CATALOGUE: readonly CopyExample[] = [
  ["Dialog title", updateDialogTitle("Global")],
  ...DESCRIPTIONS.map(
    ([label, over]): CopyExample => [
      `Description · ${label}`,
      description(over),
    ],
  ),
  ["Section · added", ADDED_BY_THIS_DEPLOY],
  ["Section · changed", CHANGED],
  ["Section · removed", REMOVED_BY_THIS_RELEASE],
  ["Section · unchanged", UNCHANGED],
  ["Section · new in this release", NEW_IN_THIS_RELEASE],
  ["Not added", NOT_ADDED],
  ["No content changes", NO_CONTENT_CHANGES],
  ["Discard local edits", DISCARD_LOCAL_EDITS],
  ["Keep the edits by importing", KEEP_WORK_BY_IMPORTING],
  ...CONSENTS.flatMap((kind): CopyExample[] => [
    [
      `Consent label · ${kind} · in a folder`,
      consentLabel(
        kind,
        consentPlace({ name: "tdd", tool: "claude" }, [
          { path: "~/.claude/skills", tool: "claude" },
        ]),
      ),
    ],
    [`Consent label · ${kind} · in a tool`, consentLabel(kind, "Codex")],
    [`Consent label · ${kind} · no place`, consentLabel(kind, null)],
    [`Consent sentence · ${kind}`, consentSentence(kind, "v0.3.4")],
  ]),
  ["Consent row · no tool", consentRowName({ name: "tdd", tool: null })],
  ["Consent row · in a tool", consentRowName({ name: "tdd", tool: "codex" })],
  ["Check every box", CHECK_EVERY_BOX],
  ["Loading the preview", LOADING_PREVIEW],
  ["Outcome heading · landed", outcomeHeading("v0.3.4", "landed")],
  ["Outcome heading · failed", outcomeHeading("v0.3.4", "failed")],
  ["Outcome heading · unconfirmed", outcomeHeading("v0.3.4", "unconfirmed")],
  ...UNLANDED.flatMap((state) =>
    [true, false].map(
      (retry): CopyExample => [
        `Outcome detail · ${state} · ${retry ? "retry offered" : "no retry"}`,
        outcomeDetail(state, RELEASES, retry),
      ],
    ),
  ),
  ["Retry update", RETRY_UPDATE],
  ["Retry update step", RETRY_UPDATE_STEP],
  ["Update again", UPDATE_AGAIN],
  ["Update incomplete", UPDATE_INCOMPLETE],
  ["Update incomplete reason", UPDATE_INCOMPLETE_REASON],
  ["Update incomplete sentence", UPDATE_INCOMPLETE_SENTENCE],
];

describe("Update target copy", () => {
  it("renders every variant as its catalogue lists it", async () => {
    await expectCopyCatalogue(CATALOGUE);
  });
});

describe("Update target copy that names a control", () => {
  const sentences = Object.entries(updateTargetCopy).flatMap(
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

describe("a release in these sentences", () => {
  it("is set apart where a failed skill stays at or loses it", () => {
    expect(machineValues(outcomeDetail("not-updated", RELEASES, true))).toEqual(
      ["v0.3.2"],
    );
    expect(machineValues(outcomeDetail("not-removed", RELEASES, true))).toEqual(
      ["v0.3.4"],
    );
  });

  it("is set apart in the description, with each folder Global writes", () => {
    expect(machineValues(description())).toEqual(["v0.3.2", "v0.3.4"]);
    expect(
      machineValues(
        description({ writesTo: ["~/.claude/skills", "~/.agents/skills"] }),
      ),
    ).toEqual(["v0.3.2", "v0.3.4", "~/.claude/skills", "~/.agents/skills"]);
  });

  it("is set apart in a discard consent", () => {
    expect(machineValues(consentSentence("discard", "v0.3.4"))).toEqual([
      "v0.3.4",
    ]);
  });
});

describe("a consent row", () => {
  const FOLDERS = [
    { path: "~/.claude/skills", tool: "claude" },
    { path: "~/.agents/skills", tool: "codex" },
  ];

  it("names the folder on Global as a machine value, the tool on a repository, else nothing", () => {
    const folder = consentPlace({ name: "tdd", tool: "codex" }, FOLDERS);
    expect(folder).not.toBeNull();
    expect(machineValues(folder ?? "")).toEqual(["~/.agents/skills"]);
    expect(consentPlace({ name: "tdd", tool: "codex" }, null)).toBe("Codex");
    expect(consentPlace({ name: "tdd", tool: null }, null)).toBeNull();
  });
});
