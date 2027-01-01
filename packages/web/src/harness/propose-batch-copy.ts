import type { ProposeBatchError } from "@maestro/core";
import {
  CREATE_PULL_REQUEST,
  CREATE_RELEASE,
  rereadLabel,
} from "../ui/control-labels";
import { CLOSE } from "../ui/dialog-copy";
import { gitAuthorNotSet } from "../ui/git-author-copy";
import type { NoticeContent, NoticeCopy } from "../ui/notice";
import { type NoticeTable, noticeFromTable } from "../ui/notice-table";
import { named, namedList, type Phrase, phrase } from "../ui/phrase";
import { targetsKeepSkills } from "./deletion-copy";
import { ITEM_WORDS } from "./item-words";
import {
  harnessHeadings,
  promoteHeadings,
  STALE_NEXT_RELEASE,
} from "./notice-copy";
import { STAGE_NAMES } from "./stage-copy";

// Propose changes, the selection bar's action on rows under Pending proposal.
export const PROPOSE_CHANGES = "Propose changes";

const changes = (count: number) => (count === 1 ? "change" : "changes");

export const proposeBatchTitle = (count: number) =>
  `Propose ${count} ${changes(count)}`;

// With no pull request opened at all, the batch only pushed its branches.
export const proposeBatchHeading = (
  opened: number,
  pushed: number,
  total: number,
) =>
  opened === 0 && pushed > 0
    ? `Pushed ${pushed} of ${total} ${changes(total)}`
    : `Proposed ${opened} of ${total} ${changes(total)}`;

export const NOT_PROPOSED = "Not proposed";
export const PROPOSED = "Proposed";
export const PROPOSED_NOTE = `Review and merge each pull request on GitHub, then select ${CREATE_RELEASE}.`;

export const proposeReportDescription = (summary: string, opened: boolean) =>
  opened ? `${summary}. ${PROPOSED_NOTE}` : `${summary}.`;
// A pushed branch whose pull request did not open: its next step, per row.
export const PULL_REQUEST_MISSING = "Pull request missing";
const BRANCH_WITHOUT_PULL_REQUEST =
  "The proposal branch is on GitHub without a pull request.";
const PULL_REQUESTS_MISSING = "Pull requests missing";

export const PULL_REQUEST_MISSING_REASON: NoticeCopy = {
  label: PULL_REQUEST_MISSING,
  message:
    "Create one on GitHub, or create it from its row on the Harness screen.",
  detail: BRANCH_WITHOUT_PULL_REQUEST,
};
export const CREATE_PULL_REQUEST_ON_GITHUB = "Create pull request on GitHub";

export const restartedMissingReason = (count: number): NoticeCopy => ({
  label: count === 1 ? PULL_REQUEST_MISSING : PULL_REQUESTS_MISSING,
  message: `On the Harness screen, select ${CREATE_PULL_REQUEST} in the menu.`,
  detail:
    count === 1
      ? BRANCH_WITHOUT_PULL_REQUEST
      : "The proposal branches are on GitHub without a pull request.",
});

export const restartedReason = (count: number): NoticeCopy =>
  count === 1
    ? {
        label: "Maestro restarted before this change was proposed",
        message: `Select it again under ${STAGE_NAMES["pending-proposal"]}.`,
      }
    : {
        label: "Maestro restarted before these changes were proposed",
        message: `Select them again under ${STAGE_NAMES["pending-proposal"]}.`,
      };

const NO_GH_CAUSE =
  "Maestro opens pull requests through gh, and gh isn't available.";

export const noGhNotice = (missing: number): NoticeCopy =>
  missing === 1
    ? {
        label: PULL_REQUEST_MISSING,
        message: `Select ${CREATE_PULL_REQUEST_ON_GITHUB}.`,
        detail: NO_GH_CAUSE,
      }
    : {
        label: PULL_REQUESTS_MISSING,
        message: `Select ${CREATE_PULL_REQUEST_ON_GITHUB} on each row.`,
        detail: NO_GH_CAUSE,
      };

// The confirmation a batch with a deletion opens on (#1828). Its wording is
// the Confirm canvas's, except where a prompt or a single change differs.

const plural = (count: number, one: string, many: string) =>
  count === 1 ? one : many;

// A deletion with no default-branch copy: its confirmation cannot run.
export const NOT_IN_NEXT_RELEASE = "Not in the next release";

/** Why the confirmation is blocked, naming each deletion it cannot confirm. */
export const notInNextReleaseNotice = (
  names: readonly string[],
): NoticeContent => ({
  level: "error",
  label: NOT_IN_NEXT_RELEASE,
  message:
    names.length === 1
      ? phrase`${namedList(names)} isn't in the next release, so there is nothing to delete. Select ${CLOSE}, then deselect it.`
      : phrase`${namedList(names)} aren't in the next release, so there is nothing to delete. Select ${CLOSE}, then deselect them.`,
});

/** The first sentence: what the batch deletes, from which origin. */
export const deletionsSentence = (
  deletions: { type: "skill" | "prompt" }[],
  origin: string,
): Phrase => {
  const total = deletions.length;
  const skills = deletions.filter((each) => each.type === "skill").length;
  const prompts = total - skills;
  const nouns =
    skills > 0 && prompts > 0
      ? "skills and prompts"
      : skills > 0
        ? plural(skills, "a skill", "skills")
        : plural(prompts, "a prompt", "prompts");
  return phrase`Each change gets its own pull request, and ${total} ${plural(total, "deletes", "delete")} ${nouns} from ${named(origin)} when merged.`;
};

/** What still holds each deleted type until the next release, one line per type. */
export const deletionsKept = (skills: number, prompts: number): string[] => {
  if (skills > 0 && prompts > 0) {
    const kept = plural(prompts, "the prompt stays", "the prompts stay");
    return [
      `${targetsKeepSkills(skills).slice(0, -1)}, and ${kept} in Prompts until you create a release.`,
    ];
  }
  if (skills > 0) return [targetsKeepSkills(skills)];
  if (prompts > 0)
    return [
      plural(
        prompts,
        "The prompt stays in Prompts until you create a release.",
        "The prompts stay in Prompts until you create a release.",
      ),
    ];
  return [];
};

const gitAuthor = gitAuthorNotSet(`select ${PROPOSE_CHANGES} again.`);

const batchHeadings: NoticeTable<ProposeBatchError> = {
  ...harnessHeadings,
  "no-answer": {
    ...promoteHeadings(ITEM_WORDS.skill)["no-answer"],
    message: `Nothing was pushed. Select ${rereadLabel("Harness")}, then select ${PROPOSE_CHANGES} again.`,
  },
  "confirmation-stale": {
    level: "error",
    label: "Confirmation out of date",
    message: `Nothing was pushed. Select ${rereadLabel("Harness")}, then select ${PROPOSE_CHANGES} again.`,
    detail: STALE_NEXT_RELEASE,
  },
  "git-identity-missing": {
    ...gitAuthor,
    message: phrase`Nothing was pushed. ${gitAuthor.message}`,
  },
  "promote-in-progress": {
    ...promoteHeadings(ITEM_WORDS.skill)["promote-in-progress"],
    message: `Wait for that change to finish, then select ${PROPOSE_CHANGES} again.`,
  },
};

export const NO_REPORT: NoticeContent = {
  level: "error",
  label: "No report from Maestro",
  message: `Some changes may already be proposed. Select ${CLOSE}, then select ${rereadLabel("Harness")} to see each one.`,
};

export const progressReadFailedNotice: NoticeContent = {
  level: "error",
  label: "Couldn't read the progress of these changes",
  message: `Some changes may already be proposed. Select ${CLOSE}, then select ${rereadLabel("Harness")}.`,
  detail: "The Maestro server didn't respond.",
};

export const gitHubUnreadAfterRestartNotice: NoticeContent = {
  level: "error",
  label: "Couldn't read GitHub",
  message: `Select ${CLOSE}, then select ${rereadLabel("Harness")}.`,
  detail: "Maestro restarted and couldn't read GitHub.",
};

/** Why the batch ran no item. */
export const proposeBatchNotice = (error: unknown): NoticeContent | null =>
  noticeFromTable(batchHeadings, error, NO_REPORT);
