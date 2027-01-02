// The row Propose to Harness on Categories in Settings, and the
// Create pull request dialog it opens.
import type {
  CategoriesProposalError,
  CategoriesProposalRow,
  CategoryCount,
} from "@maestro/core";
import { harnessHeadings } from "../harness/notice-copy";
import { stageStatusReading } from "../harness/stage-copy";
import { HARNESS_BUSY } from "../ui/busy-copy";
import {
  CREATE_PULL_REQUEST,
  rereadLabel,
  UPDATE_PULL_REQUEST,
} from "../ui/control-labels";
import { CLOSE } from "../ui/dialog-copy";
import { gitAuthorNotSet } from "../ui/git-author-copy";
import type { NoticeContent, NoticeCopy } from "../ui/notice";
import { type NoticeTable, noticeFromTable } from "../ui/notice-table";
import { type Copy, machine, named, namedList, phrase } from "../ui/phrase";
import type { StatusReading } from "../ui/status-reading";
import { CATEGORIES_NOT_READ, countWords } from "./categories-copy";

export { CREATE_PULL_REQUEST, UPDATE_PULL_REQUEST };

/** Update while the operator's own pull request is open, else create. */
export type PullRequestMode = "create" | "update";

/** The control's label in each mode. */
export const PULL_REQUEST_LABEL: Record<PullRequestMode, string> = {
  create: CREATE_PULL_REQUEST,
  update: UPDATE_PULL_REQUEST,
};

/** A pull request named in a done sentence. */
export const pullRequestName = (number: number) => `pull request #${number}`;

const REREAD_CATEGORIES = rereadLabel("Categories");

export const PULL_REQUEST_ROW = "Propose to Harness";

/** The link to the Harness screen, where the pull request shows. */
export const VIEW_ON_HARNESS = "View on Harness";

const EMPTY_SENTENCE =
  "Add or copy at least one category before creating a pull request.";
const OVER_LIMITS_SENTENCE =
  "Your list is too large for the Harness categories file. Delete categories before creating a pull request.";

export type PullRequestRowState =
  CategoriesProposalRow | { state: "reading"; listEmpty: boolean };

/** What the row shows in one state: its sentence, and why the button waits. */
export type PullRequestRowView = {
  sentence: Copy | null;
  /** Where the blocked button's cause stands; null where it can run. */
  blocked:
    | { statedIn: "sentence" }
    | { statedIn: "tooltip"; cause: string }
    | null;
  /** The chip of the state the Harness row shows, beside the link; null for none. */
  open: StatusReading | null;
  mode: PullRequestMode;
};

const EMPTY_CAUSE = "Add a category.";
const OVER_LIMITS_CAUSE = "Delete categories.";
const READING_CAUSE = "Wait while Maestro checks GitHub for pull requests.";

const blockedRow = (sentence: Copy): PullRequestRowView => ({
  sentence,
  blocked: { statedIn: "sentence" },
  open: null,
  mode: "create",
});

/** Why a list the write refuses blocks the button; null where it can run. */
const listCause = (list: string): PullRequestRowView["blocked"] =>
  list === "empty"
    ? { statedIn: "tooltip", cause: EMPTY_CAUSE }
    : list === "over-limits"
      ? { statedIn: "tooltip", cause: OVER_LIMITS_CAUSE }
      : null;

/** After the open pull request's sentence: how the operator's list stands against it; null for nothing to add. */
const againstPullRequest = (
  list: Extract<CategoriesProposalRow, { state: "own-open" }>["list"],
  number: number,
): string | null => {
  switch (list) {
    case "differs":
      return `Your categories differ from pull request #${number}.`;
    case "empty":
      return "Add or copy at least one category before updating the pull request.";
    case "over-limits":
      return OVER_LIMITS_SENTENCE;
    case "same":
      return null;
  }
};

export function pullRequestRow(row: PullRequestRowState): PullRequestRowView {
  switch (row.state) {
    case "reading":
      return row.listEmpty
        ? blockedRow(EMPTY_SENTENCE)
        : {
            sentence: null,
            blocked: { statedIn: "tooltip", cause: READING_CAUSE },
            open: null,
            mode: "create",
          };
    case "start":
      return {
        sentence:
          "Propose your categories for the connected Harness. This creates a pull request for review.",
        blocked: null,
        open: null,
        mode: "create",
      };
    case "empty":
      return blockedRow(EMPTY_SENTENCE);
    case "over-limits":
      return blockedRow(OVER_LIMITS_SENTENCE);
    case "unread":
      return blockedRow(
        `Maestro couldn't read the Harness or GitHub. Select ${REREAD_CATEGORIES} to try again.`,
      );
    case "no-usable-origin":
      return blockedRow(
        `Your clone has no GitHub origin. Point the clone's origin at the Harness repository on GitHub, then select ${REREAD_CATEGORIES}.`,
      );
    case "waiting-on-other":
      return blockedRow(
        phrase`${named(row.author)} has pull request #${row.number} open for the Harness categories. Wait until it is merged or closed.`,
      );
    // The Harness row's own sentence, with the control this row carries.
    case "pull-request-missing":
      return {
        sentence:
          "The proposal branch is on GitHub without a pull request. You can create one from your current categories.",
        blocked: listCause(row.list),
        open: stageStatusReading("pull-request-missing"),
        mode: "create",
      };
    // The Harness row's chip under Pending release; a new pull request
    // compares with the next release, which now holds the merged list.
    case "merged-not-released":
      return {
        sentence: `Pull request #${row.number} was merged. Teammates will get these categories with the next Harness release.`,
        blocked: listCause(row.list),
        open: stageStatusReading("not-yet-released"),
        mode: "create",
      };
    case "closed": {
      const next =
        "was closed without merging. You can propose your current categories in a new pull request.";
      return {
        sentence: row.byOther
          ? phrase`${named(row.author)}'s pull request #${row.number} ${next}`
          : `Pull request #${row.number} ${next}`,
        blocked: listCause(row.list),
        open: stageStatusReading("proposal-closed"),
        mode: "create",
      };
    }
    case "own-open": {
      const waiting = `Pull request #${row.number} is open and waiting for a reviewer.`;
      const asked = `A reviewer asked for changes on pull request #${row.number}.`;
      // A list the write refuses drops the call to update.
      const refused = listCause(row.list) !== null;
      const against = againstPullRequest(row.list, row.number);
      const sentences =
        row.status === "changes-requested"
          ? [
              refused
                ? asked
                : `${asked} Change your categories, then update the pull request to send them.`,
              against,
            ]
          : row.list === "same"
            ? [`${waiting} It already contains your current categories.`]
            : row.list === "differs"
              ? [
                  `${waiting} Your categories differ from it. Update the pull request to send them.`,
                ]
              : [waiting, against];
      return {
        sentence: sentences.filter((each) => each !== null).join(" "),
        blocked: refused ? { statedIn: "sentence" } : null,
        open: stageStatusReading(row.status),
        mode: "update",
      };
    }
  }
}

export const CREATE_PULL_REQUEST_BODY =
  "This creates a pull request on GitHub that replaces the Harness categories with your list.";

/** Create pull request after pull request #`number` was closed without merging. */
export const createAfterCloseBody = (
  number: number,
  deletesBranch: boolean,
) => {
  const deletion = deletesBranch ? ", and Maestro deletes its branch" : "";
  return `This creates a new pull request on GitHub that replaces the Harness categories with your list. Pull request #${number} stays closed${deletion}.`;
};

/** Heard while the difference is read; shown inside the dialog. */
export const COMPARING = "Comparing with the next release…";

export const COMPARED_WITH_NEXT_RELEASE = "Compared with the next release";
export const ADDED_TO_HARNESS = "Added to the Harness";
export const DELETED_FROM_HARNESS = "Deleted from the Harness";
export const MOVED_TO_ANOTHER_CATEGORY = "Moved to another category";

/** The Update pull request dialog's title. */
export const updatePullRequestTitle = (number: number) =>
  `${UPDATE_PULL_REQUEST} #${number}`;

export const updatePullRequestBody = (number: number) =>
  `This updates your open pull request #${number} with your current categories.`;

/** Heard while the difference against the pull request is read. */
export const comparingWithPullRequest = (number: number) =>
  `Comparing with pull request #${number}…`;

export const comparedWithPullRequest = (number: number) =>
  `Compared with pull request #${number}`;
export const ADDED_TO_PULL_REQUEST = "Added to the pull request";
export const DELETED_FROM_PULL_REQUEST = "Deleted from the pull request";

const matchesPullRequest = (number: number) =>
  `Your categories match pull request #${number}`;

export const sameAsPullRequest = (number: number) =>
  ({
    level: "info",
    label: matchesPullRequest(number),
    message: "Change your categories before you update the pull request.",
  }) as const satisfies NoticeContent;

export const pullRequestUnreadable = (number: number) =>
  ({
    level: "warning",
    label: `Couldn't compare with pull request #${number}`,
    message: `The categories file in pull request #${number} contains an error. Update the pull request.`,
  }) as const satisfies NoticeContent;

/** A group's legend with its count. */
export const groupLegend = (group: string, count: number) =>
  `${group} · ${count}`;

/** `3 skills and 2 prompts`, `1 skill`; null for none. */
export const itemsCounted = (
  skills: number,
  prompts: number,
): string | null => {
  const parts = [
    skills > 0 ? countWords(skills, "skill") : null,
    prompts > 0 ? countWords(prompts, "prompt") : null,
  ].filter((part) => part !== null);
  return parts.length === 0 ? null : parts.join(" and ");
};

/** Update pull request's warning above its danger confirm: what merging takes from the Harness. */
export const pullRequestDeletes = (
  deleted: readonly CategoryCount[],
): NoticeContent => {
  const names = namedList(deleted.map((each) => each.name));
  const skills = deleted.reduce((sum, each) => sum + each.skills, 0);
  const prompts = deleted.reduce((sum, each) => sum + each.prompts, 0);
  const items = itemsCounted(skills, prompts);
  return {
    level: "warning",
    label: `Merging deletes ${deleted.length} Harness ${deleted.length === 1 ? "category" : "categories"}`,
    message:
      items === null
        ? phrase`The Harness then no longer has ${names}.`
        : phrase`The Harness then no longer has ${names}, and ${items} ${skills + prompts === 1 ? "has" : "have"} no category.`,
  };
};

export const SAME_AS_NEXT_RELEASE = {
  level: "info",
  label: "Your categories match the next release",
  message: "A pull request would change nothing in the Harness.",
} as const satisfies NoticeContent;

export const NEXT_RELEASE_UNREADABLE = {
  level: "warning",
  label: "Couldn't compare with the next release",
  message:
    "The categories file in the next release contains an error. Your pull request replaces the whole file, so you can still create it.",
} as const satisfies NoticeContent;

/** A request the server never answered: GitHub may hold the pull request. */
const notConfirmed = (mode: PullRequestMode): NoticeCopy => ({
  label: "Pull request not confirmed",
  message: `The Maestro server didn't respond, so the pull request may already be ${mode === "update" ? "updated" : "open"}. Select ${CLOSE}, then check the Harness screen.`,
});

/** The branch is pushed and GitHub opened no pull request for it. */
export const PULL_REQUEST_NOT_OPENED = {
  level: "error",
  label: "Pull request not opened",
  message: phrase`Your categories are on the branch ${machine("maestro/list.categories")}. Select ${CLOSE}, then select ${CREATE_PULL_REQUEST} to open one.`,
} as const satisfies NoticeContent;

const headings = (
  update: number | null,
  closed: number | null,
): NoticeTable<CategoriesProposalError> => {
  const mode: PullRequestMode = update === null ? "create" : "update";
  const AGAIN = `select ${PULL_REQUEST_LABEL[mode]} again.`;
  const gitAuthor = gitAuthorNotSet(AGAIN);
  const listUnchanged = {
    level: "error",
    label: SAME_AS_NEXT_RELEASE.label,
    message: SAME_AS_NEXT_RELEASE.message,
  } as const satisfies NoticeContent;
  const notCreated = {
    level: "error",
    label:
      mode === "update"
        ? "Pull request not updated"
        : "Pull request not created",
    message: `Your categories stay as they are. Select ${CLOSE}, then ${AGAIN}`,
  } as const satisfies NoticeContent;
  return {
    "not-configured": harnessHeadings["not-configured"],
    "no-usable-origin": harnessHeadings["no-usable-origin"],
    "categories-unreadable": {
      level: "error",
      label: CATEGORIES_NOT_READ,
      message: `Select ${CLOSE}, then select ${REREAD_CATEGORIES}.`,
    },
    "no-answer": {
      level: "error",
      label: "GitHub didn't respond",
      message: `Select ${CLOSE}, then select ${REREAD_CATEGORIES} to see where the pull request stands.`,
    },
    "list-empty": {
      level: "error",
      label: "No categories to propose",
      message: EMPTY_SENTENCE,
    },
    "list-too-large": {
      level: "error",
      label: "Too many categories",
      message: OVER_LIMITS_SENTENCE,
    },
    "list-unchanged": listUnchanged,
    "proposed-by-other": {
      level: "error",
      label: "Another contributor's pull request is open",
      message: `Nothing was pushed. Wait until it is merged or closed, then ${AGAIN}`,
    },
    // Only an update compares with a pull request; a create compares with the
    // next release.
    "request-unchanged":
      update === null
        ? listUnchanged
        : {
            level: "error",
            label: matchesPullRequest(update),
            message: "Nothing was pushed.",
          },
    "proposal-changed": {
      level: "error",
      label: "Pull request changed",
      message: `Nothing was pushed. The pull request changed while this dialog was open. Select ${CLOSE}, then select ${REREAD_CATEGORIES} to see where it stands.`,
    },
    "push-elsewhere": {
      level: "error",
      label: "Different push remote",
      message:
        "Nothing was pushed. Point the clone's push remote at its origin.",
      detail: "Maestro publishes only to the origin it reads from.",
    },
    "git-identity-missing": {
      ...gitAuthor,
      message: phrase`Nothing was pushed. ${gitAuthor.message}`,
    },
    "promote-failed": notCreated,
    "push-failed-after-delete":
      closed === null
        ? notCreated
        : {
            ...notCreated,
            detail: `Maestro deleted the branch of pull request #${closed}, then couldn't push a new branch. Pull request #${closed} stays closed.`,
          },
    "promote-in-progress": {
      level: "error",
      label: HARNESS_BUSY,
      message: `Wait for that change to finish, then ${AGAIN}`,
      detail: "Maestro proposes one change at a time.",
    },
  };
};

const comparisonUnanswered = (update: number | null): NoticeContent => ({
  level: "error",
  label:
    update === null
      ? "Couldn't compare with the next release"
      : `Couldn't compare with pull request #${update}`,
  message: `Select ${CLOSE}, then select ${PULL_REQUEST_LABEL[update === null ? "create" : "update"]} again.`,
  detail: "The Maestro server didn't respond.",
});

export const pullRequestPreviewNotice = (
  error: unknown,
  update: number | null,
  closed: number | null,
): NoticeContent | null =>
  noticeFromTable(
    headings(update, closed),
    error,
    comparisonUnanswered(update),
  );

/** Why the dialog could not compare, create or update; never a claim about GitHub it cannot make. */
export const pullRequestNotice = (
  error: unknown,
  /** The operator's open pull request an update sends to; null to create one. */
  update: number | null,
  /** The closed pull request a Create pull request replaces; null for none. */
  closed: number | null,
): NoticeContent | null =>
  noticeFromTable(
    headings(update, closed),
    error,
    notConfirmed(update === null ? "create" : "update"),
  );
