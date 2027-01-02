import { describe, expect, it } from "vitest";
import { type CopyExample, expectCopyCatalogue } from "../copy-catalogue";
import { machineValues } from "../test-utils";
import {
  CHANGED_FACT,
  CHECKING_LOCAL_EDITS,
  COMPARED_FACT,
  copiesDifferNote,
  DEPLOYED_SKILLS,
  deployStateNotRead,
  deviatingFoldersValue,
  EXTRA_FILES_FACT,
  FOLDER_MISSING_LINE,
  FOLDER_MISSING_REASON,
  FORMER_CLAUDE_FOLDER,
  folderCountsLine,
  folderMetaLine,
  formerCopiesLine,
  formerFolderNote,
  GLOBAL,
  GLOBAL_FOLDERS,
  globalLocalEditsLine,
  inFoldersHint,
  localEditsCardLine,
  localEditsLine,
  NO_FILTER_MATCH,
  NO_LONGER_RELEASED_HINT,
  NO_REPOSITORIES,
  NO_TARGETS,
  NO_TOOL_DETECTED,
  noCopyInHint,
  notDetectedNote,
  notUpdatedLine,
  notWrittenNote,
  ORIGIN_NOT_READ,
  otherOriginLine,
  packageBehindNotice,
  REGISTER_STEP,
  REPO_NOT_READ,
  REPO_NOT_READ_LINE,
  REPOSITORIES,
  REPOSITORY,
  REREAD_AFTER_TOOL_START,
  skillsMissingLine,
  strayCopiesLine,
  strayCopiesNote,
  strayDiffersLine,
  TARGET_LABEL,
  TARGETS_FACT,
  TIMED_OUT_HINT,
  UNREACHED_HINT,
  VERSION_UNKNOWN,
  VIEW_SKILL_ON_GITHUB,
  WRITES_TO,
} from "./deploy-state-copy";

const AGENTS = "~/.agents/skills";
const CLAUDE = "~/.claude/skills";
const CLAUDE_WORK = "~/.claude-work/skills";
const LONG = "write-a-very-long-skill-name-that-keeps-going-on-and-on";

const notUpdated = (copies: { name: string; stillAt: string | null }[]) =>
  notUpdatedLine(AGENTS, { targetRelease: "v2.0.0", copies });

const CLEAN = { missing: 0, notUpdated: 0, localEdits: 0 };

const CATALOGUE: readonly CopyExample[] = [
  ["Target label", TARGET_LABEL],
  ["Global", GLOBAL],
  ["Repositories", REPOSITORIES],
  ["Repository", REPOSITORY],
  ["Targets fact", TARGETS_FACT],
  ["Changed fact", CHANGED_FACT],
  ["Compared fact", COMPARED_FACT],
  ["Extra files fact", EXTRA_FILES_FACT],
  ["Deployed skills", DEPLOYED_SKILLS],
  ["Version unknown", VERSION_UNKNOWN],
  ["Register step", REGISTER_STEP],
  ["No repositories", NO_REPOSITORIES],
  ["No filter match · title", NO_FILTER_MATCH.title],
  ["No filter match · description", NO_FILTER_MATCH.description],
  ["No tool detected", NO_TOOL_DETECTED],
  ["Re-read after a tool starts", REREAD_AFTER_TOOL_START],
  ["No targets · title", NO_TARGETS.title],
  ["No targets · description", NO_TARGETS.description],
  ["Package also behind · one", packageBehindNotice(["foo"])],
  ["Package also behind · two", packageBehindNotice(["foo", "bar"])],
  ["Deploy-state not read · Global", deployStateNotRead(["global"])],
  ["Deploy-state not read · repositories", deployStateNotRead(["repos"])],
  ["Deploy-state not read · both", deployStateNotRead(["global", "repos"])],
  ["Repository not read", REPO_NOT_READ],
  ["Repository not read line", REPO_NOT_READ_LINE],
  ["Folder missing reason", FOLDER_MISSING_REASON],
  ["Folder missing line", FOLDER_MISSING_LINE],
  ["Origin not read", ORIGIN_NOT_READ],
  ["View skill on GitHub", VIEW_SKILL_ON_GITHUB],
  ["Checking for local edits", CHECKING_LOCAL_EDITS],
  ["Global folders", GLOBAL_FOLDERS],
  [
    "Folder meta · three tools",
    folderMetaLine(
      { tools: ["Claude Code", "Cursor", "OpenCode"], others: false },
      CLEAN,
    ),
  ],
  [
    "Folder meta · tools and others",
    folderMetaLine(
      { tools: ["Codex", "Copilot CLI", "Cursor", "Gemini CLI"], others: true },
      CLEAN,
    ),
  ],
  [
    "Folder meta · one tool",
    folderMetaLine({ tools: ["Codex"], others: false }, CLEAN),
  ],
  [
    "Folder meta · every count",
    folderMetaLine(
      { tools: ["Claude Code"], others: false },
      { missing: 1, notUpdated: 1, localEdits: 2 },
    ),
  ],
  [
    "Folder meta · missing and local edits",
    folderMetaLine(
      { tools: ["Claude Code"], others: false },
      { missing: 1, notUpdated: 0, localEdits: 2 },
    ),
  ],
  [
    "Folder meta · not updated",
    folderMetaLine(
      { tools: ["Claude Code"], others: false },
      { missing: 0, notUpdated: 3, localEdits: 0 },
    ),
  ],
  [
    "Folder counts · local edits · one",
    folderCountsLine({ ...CLEAN, localEdits: 1 }) ?? "",
  ],
  [
    "Folder counts · local edits · two",
    folderCountsLine({ ...CLEAN, localEdits: 2 }) ?? "",
  ],
  [
    "Folder counts · missing · one",
    folderCountsLine({ ...CLEAN, missing: 1 }) ?? "",
  ],
  [
    "Folder counts · missing · two",
    folderCountsLine({ ...CLEAN, missing: 2 }) ?? "",
  ],
  [
    "Folder counts · not updated · one",
    folderCountsLine({ ...CLEAN, notUpdated: 1 }) ?? "",
  ],
  [
    "Folder counts · not updated · two",
    folderCountsLine({ ...CLEAN, notUpdated: 2 }) ?? "",
  ],
  [
    "Folder counts · every count",
    folderCountsLine({ ...CLEAN, localEdits: 2, missing: 1, notUpdated: 1 }) ??
      "",
  ],
  [
    "Folder counts · missing and not updated",
    folderCountsLine({ ...CLEAN, missing: 2, notUpdated: 3 }) ?? "",
  ],
  ["Copies differ note · one", copiesDifferNote("Codex", 1)],
  ["Copies differ note · two", copiesDifferNote("Codex", 2)],
  ["Deviating folders · one", deviatingFoldersValue([AGENTS], 2).text],
  ["Deviating folders · some", deviatingFoldersValue([AGENTS, CLAUDE], 3).text],
  ["Deviating folders · both", deviatingFoldersValue([AGENTS, CLAUDE], 2).text],
  [
    "Deviating folders · all",
    deviatingFoldersValue([AGENTS, CLAUDE, CLAUDE_WORK], 3).text,
  ],
  ["In folders hint", inFoldersHint([AGENTS, CLAUDE])],
  ["No copy in hint", noCopyInHint(AGENTS)],
  ["Writes to", WRITES_TO],
  ["Not detected", notDetectedNote("Codex")],
  ["Not written", notWrittenNote("Codex")],
  ["Skills missing · several", skillsMissingLine(AGENTS, 2, 2)],
  ["Skills missing · one of several", skillsMissingLine(AGENTS, 1, 2)],
  ["Skills missing · the one deployed", skillsMissingLine(AGENTS, 1, 1)],
  ["Stray copies note · none", strayCopiesNote("Codex", 0)],
  ["Stray copies note · one", strayCopiesNote("Codex", 1)],
  ["Stray copies note · several", strayCopiesNote("Codex", 2)],
  ["Former Claude Code folder", FORMER_CLAUDE_FOLDER],
  ["Former folder note · none", formerFolderNote(0)],
  ["Former folder note · one", formerFolderNote(1)],
  ["Former folder note · several", formerFolderNote(3)],
  ["Former copies · one", formerCopiesLine(CLAUDE, 1, CLAUDE_WORK)],
  ["Former copies · several", formerCopiesLine(CLAUDE, 3, CLAUDE_WORK)],
  [
    "Former copies · one · Claude Code not detected",
    formerCopiesLine(CLAUDE, 1, null),
  ],
  [
    "Former copies · several · Claude Code not detected",
    formerCopiesLine(CLAUDE, 3, null),
  ],
  ["Stray copies differ · one", strayDiffersLine(AGENTS, 1, "v2.0.0", "Codex")],
  [
    "Stray copies differ · several",
    strayDiffersLine(AGENTS, 2, "v2.0.0", "Codex"),
  ],
  ["Stray copies · one", strayCopiesLine(AGENTS, ["code-review"], CLAUDE)],
  [
    "Stray copies · two",
    strayCopiesLine(AGENTS, ["code-review", "tdd"], CLAUDE),
  ],
  [
    "Stray copies · three",
    strayCopiesLine(AGENTS, ["code-review", "tdd", "commit-message"], CLAUDE),
  ],
  [
    "Not updated · one copy",
    notUpdated([{ name: "code-review", stillAt: "v1.0.0" }]),
  ],
  [
    "Not updated · several copies at one release",
    notUpdated([
      { name: "code-review", stillAt: "v1.0.0" },
      { name: "commit-message", stillAt: "v1.0.0" },
    ]),
  ],
  [
    "Not updated · several copies at different releases",
    notUpdated([
      { name: "code-review", stillAt: "v1.1.0" },
      { name: "commit-message", stillAt: "v1.0.0" },
    ]),
  ],
  [
    "Not updated · one copy at no known release",
    notUpdated([{ name: "code-review", stillAt: null }]),
  ],
  [
    "Not updated · several copies, one at no known release",
    notUpdated([
      { name: "code-review", stillAt: "v1.0.0" },
      { name: "commit-message", stillAt: null },
    ]),
  ],
  ["Other origin · one", otherOriginLine(["acme/harness"])],
  ["Other origin · two", otherOriginLine(["a/b", "c/d"])],
  ["Local edits · one skill", localEditsLine(["tdd"], false)],
  [
    "Local edits · three skills",
    localEditsLine(["tdd", "grill", "review"], false),
  ],
  ["Local edits · long skill name", localEditsLine([LONG, "tdd"], false)],
  ["Local edits · target behind", localEditsLine(["tdd", "review"], true)],
  ["Global local edits · one", globalLocalEditsLine(1, false)],
  ["Global local edits · several", globalLocalEditsLine(2, false)],
  ["Global local edits · one · behind", globalLocalEditsLine(1, true)],
  ["Global local edits · several · behind", globalLocalEditsLine(2, true)],
  ["Local edits hover card", localEditsCardLine(["tdd"], null)],
  ["Local edits hover card · behind", localEditsCardLine(["tdd"], "v0.3.4")],
  ["No longer released hint", NO_LONGER_RELEASED_HINT],
  ["Update check didn't run hint", UNREACHED_HINT],
  ["Update check timed out hint", TIMED_OUT_HINT],
];

describe("Deploy-state copy", () => {
  it("renders every variant as its catalogue lists it", async () => {
    await expectCopyCatalogue(CATALOGUE);
  });

  it("raises the band's failed read as an error and a package behind as information", () => {
    expect(deployStateNotRead(["global"]).level).toBe("error");
    expect(packageBehindNotice(["foo"]).level).toBe("info");
  });

  it("sets apart one deviating folder's path, never a count", () => {
    expect(deviatingFoldersValue([AGENTS], 2).machine).toBe(true);
    expect(deviatingFoldersValue([AGENTS, CLAUDE], 3).machine).toBe(false);
  });

  it("gives a folder without a deviating skill no counts line", () => {
    expect(folderCountsLine(CLEAN)).toBeNull();
  });

  it("names no copy where none is still at another release", () => {
    expect(machineValues(notUpdated([]))).toEqual([]);
  });

  it("sets apart each folder and release in these sentences", () => {
    expect(machineValues(formerCopiesLine(CLAUDE, 1, CLAUDE_WORK))).toEqual([
      CLAUDE,
      "CLAUDE_CONFIG_DIR",
      CLAUDE_WORK,
    ]);
    expect(
      machineValues(strayDiffersLine(AGENTS, 1, "v2.0.0", "Codex")),
    ).toEqual([AGENTS, "v2.0.0"]);
  });
});
