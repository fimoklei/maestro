import { describe, expect, it } from "vitest";
import { machineValues, unselectedControls } from "../test-utils";
import { plainText } from "../ui/phrase";
import * as updateTargetCopy from "./update-target-copy";
import {
  CHECK_EVERY_BOX,
  consentLabel,
  consentPlace,
  consentSentence,
  KEEP_WORK_BY_IMPORTING,
  outcomeDetail,
  RETRY_UPDATE_STEP,
  UPDATE_INCOMPLETE_SENTENCE,
  updateDescription,
} from "./update-target-copy";

describe("the Update target cause", () => {
  it("keeps the approved sentence for a missing consent", () => {
    expect(CHECK_EVERY_BOX).toBe("Check every box.");
  });

  it("keeps the approved sentence for keeping local edits", () => {
    expect(KEEP_WORK_BY_IMPORTING).toBe(
      "To keep the edits instead, cancel this update and select Import local edits.",
    );
  });

  it("asks the Report to retry the update, and the notice to select Retry update", () => {
    expect(RETRY_UPDATE_STEP).toBe("Retry the update to run it again.");
    expect(UPDATE_INCOMPLETE_SENTENCE).toBe(
      "The update is incomplete. Select Retry update to run the same release again.",
    );
  });
});

// Contract tests: the words live once, in the copy module and the rendered
// tests of the Update target dialog, its outcome report and the target pane.
// These prove the rules every sentence keeps.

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
  const releases = { from: "v0.3.2", to: "v0.3.4" };

  it("is set apart where a failed skill stays at or loses it", () => {
    expect(machineValues(outcomeDetail("not-updated", releases, true))).toEqual(
      ["v0.3.2"],
    );
    expect(machineValues(outcomeDetail("not-removed", releases, true))).toEqual(
      ["v0.3.4"],
    );
  });
});

describe("the Update target description", () => {
  const counts = { changed: 2, removed: 1, unchanged: 3 };
  const releases = { from: "v0.3.2", to: "v0.3.4" };

  it("states the change and the release move on a repository", () => {
    const copy = updateDescription({
      counts,
      ...releases,
      writesTo: null,
      notDetected: [],
    });
    expect(plainText(copy)).toBe(
      "Updates 2 skills, removes 1, leaves 3 unchanged. Release v0.3.2 → v0.3.4.",
    );
    expect(machineValues(copy)).toEqual(["v0.3.2", "v0.3.4"]);
  });

  it("names the folders Global writes to", () => {
    const copy = updateDescription({
      counts,
      ...releases,
      writesTo: ["~/.claude/skills", "~/.agents/skills"],
      notDetected: [],
    });
    expect(plainText(copy)).toBe(
      "Updates 2 skills, removes 1, leaves 3 unchanged. Release v0.3.2 → v0.3.4. Writes to ~/.claude/skills and ~/.agents/skills.",
    );
    expect(machineValues(copy)).toEqual([
      "v0.3.2",
      "v0.3.4",
      "~/.claude/skills",
      "~/.agents/skills",
    ]);
  });

  it("names one folder alone, and none when Global writes none", () => {
    expect(
      plainText(
        updateDescription({
          counts,
          ...releases,
          writesTo: ["~/.claude/skills"],
          notDetected: [],
        }),
      ),
    ).toBe(
      "Updates 2 skills, removes 1, leaves 3 unchanged. Release v0.3.2 → v0.3.4. Writes to ~/.claude/skills.",
    );
    expect(
      plainText(
        updateDescription({
          counts,
          ...releases,
          writesTo: [],
          notDetected: [],
        }),
      ),
    ).toBe(
      "Updates 2 skills, removes 1, leaves 3 unchanged. Release v0.3.2 → v0.3.4.",
    );
  });

  it("names each tool Global skips because it isn't detected", () => {
    const writesTo = ["~/.claude/skills"];
    expect(
      plainText(
        updateDescription({
          counts,
          ...releases,
          writesTo,
          notDetected: ["Codex"],
        }),
      ),
    ).toBe(
      "Updates 2 skills, removes 1, leaves 3 unchanged. Release v0.3.2 → v0.3.4. Writes to ~/.claude/skills. Codex isn't detected.",
    );
    expect(
      plainText(
        updateDescription({
          counts,
          ...releases,
          writesTo,
          notDetected: ["Codex", "Cursor"],
        }),
      ),
    ).toBe(
      "Updates 2 skills, removes 1, leaves 3 unchanged. Release v0.3.2 → v0.3.4. Writes to ~/.claude/skills. Codex and Cursor aren't detected.",
    );
  });

  it("counts one skill and none", () => {
    expect(
      plainText(
        updateDescription({
          counts: { changed: 1, removed: 0, unchanged: 0 },
          ...releases,
          writesTo: null,
          notDetected: [],
        }),
      ),
    ).toBe(
      "Updates 1 skill, removes 0, leaves 0 unchanged. Release v0.3.2 → v0.3.4.",
    );
    expect(
      plainText(
        updateDescription({
          counts: { changed: 0, removed: 0, unchanged: 5 },
          ...releases,
          writesTo: null,
          notDetected: [],
        }),
      ),
    ).toBe(
      "Updates 0 skills, removes 0, leaves 5 unchanged. Release v0.3.2 → v0.3.4.",
    );
  });
});

describe("a consent row", () => {
  const FOLDERS = [
    { path: "~/.claude/skills", tool: "claude" },
    { path: "~/.agents/skills", tool: "codex" },
  ];

  it("names the folder on Global, the tool on a repository, else nothing", () => {
    expect(consentPlace({ name: "tdd", tool: "codex" }, FOLDERS)).toBe(
      "~/.agents/skills",
    );
    expect(consentPlace({ name: "tdd", tool: "codex" }, null)).toBe("Codex");
    expect(consentPlace({ name: "tdd", tool: null }, null)).toBeNull();
  });

  it("labels the consent by what it does and where, never the skill", () => {
    expect(consentLabel("discard", "~/.claude/skills")).toBe(
      "Discard local edits in ~/.claude/skills",
    );
    expect(consentLabel("discard", null)).toBe("Discard local edits");
    expect(consentLabel("unverified", "Codex")).toBe(
      "Overwrite unverified copy in Codex",
    );
    expect(consentLabel("unverified", null)).toBe("Overwrite unverified copy");
  });

  it("says what each consent costs", () => {
    const discard = consentSentence("discard", "v0.3.4");
    expect(plainText(discard)).toBe("Replaces the edits with release v0.3.4.");
    expect(machineValues(discard)).toEqual(["v0.3.4"]);
    expect(plainText(consentSentence("unverified", "v0.3.4"))).toBe(
      "Maestro couldn't verify this copy.",
    );
  });
});
