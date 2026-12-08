import { describe, expect, it } from "vitest";
import { HttpError } from "../api/http";
import { plainText } from "../ui/phrase";
import {
  deletionsKept,
  deletionsSentence,
  gitHubUnreadAfterRestartNotice,
  NO_REPORT,
  noGhNotice,
  notInNextReleaseNotice,
  PROPOSE_CHANGES,
  PROPOSED_NOTE,
  PULL_REQUEST_MISSING_DETAIL,
  progressReadFailedNotice,
  proposeBatchHeading,
  proposeBatchNotice,
  proposeBatchTitle,
  proposeReportDescription,
  RESTARTED_PULL_REQUEST_MISSING_DETAIL,
  restartedNote,
} from "./propose-batch-copy";

// The approved Propose changes words, as exact strings.
describe("Propose changes copy", () => {
  it("counts one change and several", () => {
    expect(PROPOSE_CHANGES).toBe("Propose changes");
    expect(proposeBatchTitle(1)).toBe("Propose 1 change");
    expect(proposeBatchTitle(9)).toBe("Propose 9 changes");
    expect(proposeBatchHeading(1, 1, 1)).toBe("Proposed 1 of 1 change");
    expect(proposeBatchHeading(0, 0, 9)).toBe("Proposed 0 of 9 changes");
    expect(proposeBatchHeading(7, 9, 9)).toBe("Proposed 7 of 9 changes");
  });

  it("blocks a deletion that is not in the next release, for one and several", () => {
    const one = notInNextReleaseNotice(["old-deploy"]);
    expect(one.label).toBe("Not in the next release");
    expect(plainText(one.message)).toBe(
      "old-deploy isn't in the next release, so there is nothing to delete. Select Close, then deselect it.",
    );
    expect(
      plainText(
        notInNextReleaseNotice(["old-deploy", "legacy-review"]).message,
      ),
    ).toBe(
      "old-deploy and legacy-review aren't in the next release, so there is nothing to delete. Select Close, then deselect them.",
    );
  });

  it("sends a row with no pull request to GitHub or to its own row", () => {
    expect(PULL_REQUEST_MISSING_DETAIL).toBe(
      "The proposal branch is on GitHub without a pull request. Create one on GitHub, or create it from its row on the Harness screen.",
    );
  });

  it("states once that gh is missing, for one row and several", () => {
    const cause =
      "Maestro opens pull requests through gh, and gh isn't available.";
    expect(noGhNotice(1)).toEqual({
      label: "Pull request not opened",
      message: "Select Create pull request on GitHub.",
      detail: cause,
    });
    expect(noGhNotice(9)).toEqual({
      label: "Pull requests not opened",
      message: "Select Create pull request on GitHub on each row.",
      detail: cause,
    });
  });

  it("says pushed, not proposed, when no pull request opened", () => {
    expect(proposeBatchHeading(0, 9, 9)).toBe("Pushed 9 of 9 changes");
  });

  it("states the Report's summary, then the next step once a pull request opened", () => {
    expect(proposeReportDescription("Proposed 3 of 4 changes", true)).toBe(
      "Proposed 3 of 4 changes. Review and merge each pull request on GitHub, then select Create a release.",
    );
    expect(proposeReportDescription("Proposed 1 of 1 change", true)).toBe(
      "Proposed 1 of 1 change. Review and merge each pull request on GitHub, then select Create a release.",
    );
    expect(proposeReportDescription("Pushed 9 of 9 changes", false)).toBe(
      "Pushed 9 of 9 changes.",
    );
    expect(proposeReportDescription("Proposed 0 of 9 changes", false)).toBe(
      "Proposed 0 of 9 changes.",
    );
  });

  it("names the next step after the proposed items", () => {
    expect(PROPOSED_NOTE).toBe(
      "Review and merge each pull request on GitHub, then select Create a release.",
    );
  });

  it("says what the deletions delete, by count and kind", () => {
    const skill = { type: "skill" as const };
    const prompt = { type: "prompt" as const };
    const sentence = (deleted: { type: "skill" | "prompt" }[]) =>
      plainText(deletionsSentence(deleted, "fimoklei/harness"));
    expect(sentence([skill, skill])).toBe(
      "Each change gets its own pull request, and 2 delete skills from fimoklei/harness when merged.",
    );
    expect(sentence([skill])).toBe(
      "Each change gets its own pull request, and 1 deletes a skill from fimoklei/harness when merged.",
    );
    expect(sentence([prompt])).toBe(
      "Each change gets its own pull request, and 1 deletes a prompt from fimoklei/harness when merged.",
    );
    expect(sentence([skill, prompt])).toBe(
      "Each change gets its own pull request, and 2 delete skills and prompts from fimoklei/harness when merged.",
    );
  });

  it("says what keeps each deleted kind until the next release", () => {
    expect(deletionsKept(2, 0)).toEqual([
      "Your targets keep the skills until you update the targets to the new release.",
    ]);
    expect(deletionsKept(1, 0)).toEqual([
      "Your targets keep the skill until you update the targets to the new release.",
    ]);
    expect(deletionsKept(0, 2)).toEqual([
      "The prompts stay in Prompts until you create a release.",
    ]);
    expect(deletionsKept(0, 1)).toEqual([
      "The prompt stays in Prompts until you create a release.",
    ]);
    expect(deletionsKept(1, 1)).toEqual([
      "Your targets keep the skill until you update the targets to the new release, and the prompt stays in Prompts until you create a release.",
    ]);
    expect(deletionsKept(2, 3)).toEqual([
      "Your targets keep the skills until you update the targets to the new release, and the prompts stay in Prompts until you create a release.",
    ]);
    expect(deletionsKept(0, 0)).toEqual([]);
  });

  it("states a progress read that failed or timed out", () => {
    expect(progressReadFailedNotice).toEqual({
      level: "error",
      label: "Couldn't read the progress of these changes",
      message:
        "Some changes may already be proposed. Select Close, then select Re-read Harness.",
      detail: "The Maestro server didn't respond.",
    });
  });

  it("sends the changes a restart left unproposed back to Pending proposal, for one and several", () => {
    expect(restartedNote(1)).toBe(
      "Maestro restarted before this change was proposed. Select it again under Pending proposal.",
    );
    expect(restartedNote(9)).toBe(
      "Maestro restarted before these changes were proposed. Select them again under Pending proposal.",
    );
  });

  it("sends a row a restart left without a pull request to its menu", () => {
    expect(RESTARTED_PULL_REQUEST_MISSING_DETAIL).toBe(
      "The proposal branch is on GitHub without a pull request. On the Harness screen, select Create pull request in the menu.",
    );
  });

  it("states a restart after which GitHub could not be read", () => {
    expect(gitHubUnreadAfterRestartNotice).toEqual({
      level: "error",
      label: "Couldn't read GitHub",
      message: "Select Close, then select Re-read Harness.",
      detail: "Maestro restarted and couldn't read GitHub.",
    });
  });

  it("states a run that ended without a report", () => {
    expect(NO_REPORT).toEqual({
      level: "error",
      label: "No report from Maestro",
      message:
        "Some changes may already be proposed. Select Close, then select Re-read Harness to see each one.",
    });
  });

  it("refuses a second batch with the batch's own control", () => {
    expect(
      proposeBatchNotice(
        new HttpError(409, "", "promote-in-progress", {
          error: "promote-in-progress",
        }),
      ),
    ).toMatchObject({
      label: "Harness busy",
      message:
        "Wait for that change to finish, then select Propose changes again.",
      detail: "Maestro proposes one change at a time.",
    });
  });
});
