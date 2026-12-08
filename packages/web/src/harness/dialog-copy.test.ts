import { describe, expect, it } from "vitest";
import { plainText } from "../ui/phrase";
import {
  deletionTitle,
  NEXT_RELEASE_COMMIT_FACT,
  NEXT_RELEASE_COMMIT_HINT,
} from "./deletion-copy";
import {
  DISCARD_HINT,
  discardBody,
  discardTitle,
  EMPTY_RELEASE_PLAN,
  FINDING_TEXT,
  inFlightNotice,
  listWithdrawBody,
  PENDING_RELEASE_COLUMNS,
  RELEASE_WITHDRAWAL_CHECKING,
  RESTORE_KEEPS_PROPOSAL,
  RESTORED_FROM_HINT,
  releaseDescription,
  releaseWithdrawalBody,
  releaseWithdrawalTitle,
  restoreTitle,
  rootSkillFileNotice,
  skillChecksNotice,
  withdrawBody,
  withdrawTitle,
} from "./dialog-copy";

describe("publishing a release", () => {
  it("states the tag it pushes and that targets keep their skills", () => {
    expect(plainText(releaseDescription("main", "v2.0.0"))).toBe(
      "Tags the newest commit on main as v2.0.0 on GitHub. Your targets keep their skills until you update them.",
    );
  });
});

describe("the Pending release table", () => {
  it("heads its columns Name, Change and Author", () => {
    expect(PENDING_RELEASE_COLUMNS).toEqual({
      name: "Name",
      change: "Change",
      author: "Author",
    });
  });
});

describe("withdrawing the categories list", () => {
  it("states that the branch goes, with any open pull request, and the categories stay", () => {
    expect(withdrawTitle("Categories")).toBe(
      "Withdraw proposal for Categories",
    );
    expect(listWithdrawBody(null)).toBe(
      "This deletes the proposal branch on GitHub. Your categories stay as they are.",
    );
    expect(listWithdrawBody(45)).toBe(
      "This closes pull request #45 and deletes the proposal branch on GitHub. Your categories stay as they are.",
    );
  });
});

describe("Harness dialog copy", () => {
  it("titles each confirmation with its act and the item's name", () => {
    expect(deletionTitle("tdd")).toBe("Delete tdd");
    expect(discardTitle("tdd")).toBe("Discard change for tdd");
    expect(restoreTitle("tdd")).toBe("Restore tdd");
    expect(withdrawTitle("tdd")).toBe("Withdraw proposal for tdd");
    expect(releaseWithdrawalTitle("tdd")).toBe("Withdraw tdd from release");
  });

  it("states the hints under the facts a confirmation is given against", () => {
    // The author confirms against the next release, never a branch (#1731).
    expect(NEXT_RELEASE_COMMIT_FACT).toBe("Next release commit");
    expect(NEXT_RELEASE_COMMIT_HINT).toBe(
      "If the next release changes before you confirm, nothing is pushed.",
    );
    expect(DISCARD_HINT).toBe(
      "If the next release changes before you confirm, nothing is discarded.",
    );
    expect(RESTORED_FROM_HINT).toBe(
      "If your clone's last commit moves before you confirm, nothing is restored.",
    );
    expect(RESTORE_KEEPS_PROPOSAL).toBe("Your proposal remains unchanged.");
  });

  it("names the pull request in a withdrawal only where one is open (#1639)", () => {
    expect(plainText(withdrawBody("skill", true))).toBe(
      "This replaces the skill folder in your clone, not its deployed copies, with its copy in the next release, then closes the pull request and deletes the proposal branch. You can't recover your changes.",
    );
    expect(plainText(withdrawBody("skill", false))).toBe(
      "This replaces the skill folder in your clone, not its deployed copies, with its copy in the next release, then deletes the proposal branch. You can't recover your changes.",
    );
  });

  it("replaces a discarded change with its copy in the next release", () => {
    expect(plainText(discardBody("skill"))).toBe(
      "This replaces the skill folder in your clone, not its deployed copies, with its copy in the next release. You can't recover your changes.",
    );
    expect(plainText(withdrawBody("prompt", false))).toBe(
      "This replaces the prompt file in your clone with its copy in the next release, then deletes the proposal branch. You can't recover your changes.",
    );
    expect(plainText(discardBody("prompt"))).toBe(
      "This replaces the prompt file in your clone with its copy in the next release. You can't recover your changes.",
    );
  });

  const OUT = "This takes testing out of the next release on GitHub.";
  const SKILL_STAYS =
    "Your copy in the clone stays as it is. The skill then waits under Pending proposal. Deployed copies remain unchanged.";
  it.each([
    ["skill", "edit", OUT, SKILL_STAYS],
    ["skill", "addition", OUT, SKILL_STAYS],
    ["skill", "deletion", OUT, SKILL_STAYS],
    ["skill", "rename", `${OUT} tdd returns to the next release.`, SKILL_STAYS],
    [
      "prompt",
      "edit",
      OUT,
      "Your copy in the clone stays as it is. The prompt then waits under Pending proposal.",
    ],
  ] as const)(
    "states what a withdrawal from release of a %s %s changes on GitHub, then what stays",
    (type, change, changes, stays) => {
      const body = releaseWithdrawalBody(type, "testing", change, "tdd");
      expect(plainText(body.changes)).toBe(changes);
      expect(plainText(body.stays)).toBe(stays);
    },
  );

  it("states the withdrawal check while it reads GitHub", () => {
    expect(RELEASE_WITHDRAWAL_CHECKING).toBe("Checking what GitHub holds…");
  });

  it("warns about skill checks in one wording, naming the step still open", () => {
    expect(
      skillChecksNotice("import", ["SKILL.md is over 500 lines."]),
    ).toEqual({
      level: "warning",
      label: "Skill checks found issues",
      message: "You can still import the skill.",
      items: ["SKILL.md is over 500 lines."],
    });
    expect(skillChecksNotice("update", []).message).toBe(
      "You can still update the skill.",
    );
    expect(skillChecksNotice("publish", []).message).toBe(
      "You can still publish the release.",
    );
  });

  it("warns about in-flight items by name, and says nothing without them", () => {
    expect(inFlightNotice([])).toBeNull();
    const one = inFlightNotice(["research"]);
    expect(one?.level).toBe("warning");
    expect(one?.label).toBe("Release uses older versions");
    expect(plainText(one?.message ?? "")).toBe(
      "These skills and prompts have newer changes that aren't merged: research.",
    );
    expect(
      plainText(inFlightNotice(["research", "standup", "tdd"])?.message ?? ""),
    ).toBe(
      "These skills and prompts have newer changes that aren't merged: research, standup and tdd.",
    );
  });

  it("blocks a release on a root SKILL.md, naming the file and the branch", () => {
    const notice = rootSkillFileNotice("main");

    expect(notice.level).toBe("error");
    expect(notice.label).toBe("SKILL.md at the Harness root");
    expect(plainText(notice.message)).toBe(
      "Remove SKILL.md from the root of main on GitHub. Select Re-read Harness, then select Create a release again.",
    );
    expect(notice.detail).toBe(
      "Every target would get the whole Harness as one skill.",
    );
  });

  it("states each release check as a fact about the skill", () => {
    expect(FINDING_TEXT).toEqual({
      "missing-manifest": "has no SKILL.md.",
      "invalid-frontmatter": "has frontmatter Maestro can't read.",
      "empty-description": "has an empty description.",
    });
  });
});

describe("the empty release plan", () => {
  it("says what holds the release back, after a release and before the first", () => {
    expect(EMPTY_RELEASE_PLAN).toEqual({
      released:
        "No change has merged since the latest release. A proposed change can be released once its pull request is merged on GitHub.",
      unreleased:
        "The next release doesn't contain skills or prompts yet. A skill or prompt can be released once its pull request is merged on GitHub.",
    });
  });
});
