import { describe, expect, it } from "vitest";
import { UP_TO_DATE } from "../inventory/skill-status";
import { reading, type StatusReading } from "../ui/status-reading";
import { copiesDifferNote, folderCountsLine } from "./deploy-state-copy";
import { folderLine } from "./folder-line";
import type { FolderCounts } from "./global-skill-readings";
import { IN_SYNC, LOCAL_EDITS, NOT_UPDATED } from "./target-status";

const CLEAN: FolderCounts = { missing: 0, notUpdated: 0, localEdits: 0 };
const EDITED: FolderCounts = { missing: 1, notUpdated: 1, localEdits: 2 };
const UNKNOWN = reading("Unknown", "unknown");
const DEPLOY_INCOMPLETE = reading("Deploy incomplete", "attention");

const written = (word: StatusReading | null, counts = CLEAN) =>
  ({ written: true, word, counts }) as const;
const unwritten = (differing: number) =>
  ({ written: false, tool: "Codex", differing }) as const;
const text = (words: string | null, muted = false) => ({
  kind: "text",
  text: words,
  muted,
});

describe("folderLine", () => {
  it.each([
    [
      "its counts",
      written(LOCAL_EDITS, EDITED),
      text(folderCountsLine(EDITED)),
    ],
    [
      "its counts while the update check runs",
      written(null, EDITED),
      text(folderCountsLine(EDITED)),
    ],
    [
      "its counts over an unfinished operation",
      written(DEPLOY_INCOMPLETE, EDITED),
      text(folderCountsLine(EDITED)),
    ],
    [
      "a muted word where every copy is fine",
      written(UP_TO_DATE),
      text(UP_TO_DATE.word, true),
    ],
    ["Unknown where unread", written(UNKNOWN), text(UNKNOWN.word)],
    [
      "any other word as it is",
      written(DEPLOY_INCOMPLETE),
      text(DEPLOY_INCOMPLETE.word),
    ],
    ["that it is still read", written(null), { kind: "reading" }],
  ])("gives a folder Global writes %s", (_, folder, line) => {
    expect(folderLine(folder, LOCAL_EDITS)).toEqual(line);
  });

  it.each([
    [
      "a reason where its copies make Global read Not updated",
      2,
      NOT_UPDATED,
      text(copiesDifferNote("Codex", 2)),
    ],
    ["no row where no copy differs", 0, NOT_UPDATED, { kind: "no-row" }],
    ["no row where Global reads otherwise", 2, LOCAL_EDITS, { kind: "no-row" }],
    ["no row where Global is in sync", 0, IN_SYNC, { kind: "no-row" }],
    ["no row while Global is still read", 2, null, { kind: "no-row" }],
  ])(
    "gives a folder Global does not write %s",
    (_, differing, global, line) => {
      expect(folderLine(unwritten(differing), global)).toEqual(line);
    },
  );
});
