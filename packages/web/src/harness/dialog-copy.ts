import type {
  DiscardEffect,
  HarnessChange,
  HarnessPrimitiveType,
  HarnessStageRow,
  ItemWithdrawalEffect,
  NameWithdrawalEffect,
  StructuralProblem,
  WithdrawEffect,
} from "@maestro/core";
import { NEXT_RELEASE } from "../ui/band-copy";
import {
  CREATE_RELEASE,
  DISCARD_CHANGE,
  rereadLabel,
  WITHDRAW_PROPOSAL,
} from "../ui/control-labels";
import type { NoticeContent, Problem } from "../ui/notice";
import {
  type Copy,
  machine,
  named,
  namedList,
  type Phrase,
  phrase,
} from "../ui/phrase";
import { ITEM_WORDS } from "./item-words";

const SKILL_CHECKS_FOUND_ISSUES = "Skill checks found issues";

const SKILL_CHECKS_MESSAGES = {
  import: "You can still import the skill.",
  update: "You can still update the skill.",
  publish: "You can still publish the release.",
  "publish-blocked": "Fix each skill in the Harness.",
};

// Reported, never blocking: the skill still ships or imports (#519).
export const skillChecksNotice = (
  step: keyof typeof SKILL_CHECKS_MESSAGES,
  items: readonly Copy[],
): NoticeContent => ({
  level: "warning",
  label: SKILL_CHECKS_FOUND_ISSUES,
  message: SKILL_CHECKS_MESSAGES[step],
  items,
});

export const skillCheckProblem = (problem: StructuralProblem): Problem => ({
  tone: "attention",
  label: SKILL_CHECKS_FOUND_ISSUES,
  message: `This skill ${FINDING_TEXT[problem]}`,
});

// Reported, never blocking: the release ships what is merged.
export const inFlightNotice = (
  names: readonly string[],
): NoticeContent | null =>
  names.length === 0
    ? null
    : {
        level: "warning",
        label: "Other changes aren't merged",
        message: phrase`These skills and prompts have changes that aren't part of this release: ${namedList(names)}.`,
      };

const CHANGED_ITEM: Record<HarnessStageRow["type"], string> = {
  skill: "this skill",
  prompt: "this prompt",
  categories: "the categories",
};

export const unmergedChangeProblem = (
  type: HarnessStageRow["type"],
): Problem => ({
  tone: "attention",
  label: "Another change isn't merged",
  message: `The other change to ${CHANGED_ITEM[type]} isn't part of this release.`,
});

export const PENDING_RELEASE_COLUMNS = {
  name: "Name",
  change: "Change",
  author: "Author",
} as const;

export const ROOT_SKILL_FILE = "SKILL.md at the Harness root";
const ROOT_SKILL_FILE_CAUSE =
  "Every target would get the whole Harness as one skill.";

/** The release plan's block on a root SKILL.md, before anything is published. */
export const rootSkillFileNotice = (defaultBranch: string): NoticeContent => ({
  level: "error",
  label: ROOT_SKILL_FILE,
  message: phrase`Remove SKILL.md from the root of ${machine(defaultBranch)} on GitHub. Select ${rereadLabel("Harness")}, then select ${CREATE_RELEASE} again.`,
  detail: ROOT_SKILL_FILE_CAUSE,
});

// Follows the skill's name in the release's checks notice.
export const FINDING_TEXT: Record<StructuralProblem, string> = {
  "missing-manifest": "has no SKILL.md.",
  "invalid-frontmatter": "has frontmatter Maestro can't read.",
  "empty-description": "has an empty description.",
};

export const CLONE_CHECKING = "Checking your clone…";

export const restoreTitle = (name: string) => `Restore ${name}`;

export const restoreBody = (type: HarnessPrimitiveType): Phrase =>
  phrase`This brings back the ${ITEM_WORDS[type].noun} ${ITEM_WORDS[type].holder} from your clone's last commit. Changes made after that commit don't come back.`;

export const RESTORE_KEEPS_PROPOSAL = "Your proposal remains unchanged.";

export const RESTORED_FROM_FACT = "Restored from";

export const RESTORED_FROM_HINT =
  "If your clone's last commit changes before you confirm, nothing is restored.";

const withDeployedCopies = (type: HarnessPrimitiveType, body: Phrase) =>
  ITEM_WORDS[type].deploys
    ? phrase`${body} Deployed copies remain unchanged.`
    : body;

const CANT_RECOVER = "You can't recover your changes.";

const DEPLOYED_COPIES_UNCHANGED = "Deployed copies remain unchanged.";

const CLONE_STAYS = "Your clone stays as it is.";

export type ConfirmationBody = { changes: Phrase; stays: Copy | null };

const keepsDeployedCopies = (
  type: HarnessPrimitiveType,
  changes: Phrase,
): ConfirmationBody => ({
  changes,
  stays: ITEM_WORDS[type].deploys ? DEPLOYED_COPIES_UNCHANGED : null,
});

export const discardBody = (
  type: HarnessPrimitiveType,
  effect: DiscardEffect,
): ConfirmationBody => {
  const w = ITEM_WORDS[type];
  switch (effect) {
    case "replaced":
      return keepsDeployedCopies(
        type,
        phrase`This replaces the ${w.noun} ${w.holder} in your clone with its copy in ${NEXT_RELEASE}. ${CANT_RECOVER}`,
      );
  }
};

export const discardTitle = (name: string) => `${DISCARD_CHANGE} for ${name}`;

export const DISCARD_HINT = `If ${NEXT_RELEASE} changes before you confirm, nothing is discarded.`;

export const withdrawTitle = (name: string) =>
  `${WITHDRAW_PROPOSAL} for ${name}`;

export const PULL_REQUEST_FACT = "Pull request";

export const withdrawBody = (
  type: HarnessPrimitiveType,
  effect: WithdrawEffect,
  closesRequest: boolean,
): ConfirmationBody => {
  const w = ITEM_WORDS[type];
  const branch = closesRequest
    ? ", closes the pull request and deletes the proposal branch"
    : " and deletes the proposal branch";
  switch (effect) {
    case "deleted":
      return {
        changes: phrase`This deletes the ${w.noun} ${w.holder} from your clone${branch}. ${CANT_RECOVER}`,
        stays: null,
      };
    case "put-back":
      return keepsDeployedCopies(
        type,
        phrase`This puts the ${w.noun} ${w.holder} back in your clone from ${NEXT_RELEASE}${branch}.`,
      );
    case "replaced":
      return keepsDeployedCopies(
        type,
        phrase`This replaces the ${w.noun} ${w.holder} in your clone with its copy in ${NEXT_RELEASE}${branch}. ${CANT_RECOVER}`,
      );
    case "unchanged":
      return {
        changes: closesRequest
          ? phrase`This closes the pull request and deletes the proposal branch.`
          : phrase`This deletes the proposal branch.`,
        stays: CLONE_STAYS,
      };
  }
};

// The list is built from the operator's own categories, never the clone, so
// nothing in the clone changes.
export const listWithdrawBody = (number: number | null): string =>
  number === null
    ? "This deletes the proposal branch on GitHub. Your categories stay as they are."
    : `This closes pull request #${number} and deletes the proposal branch on GitHub. Your categories stay as they are.`;

export const WITHDRAW_CHECKING = "Checking for changes not yet proposed…";

/** The files a withdrawal would lose; null where none would be. */
export const unproposedNotice = (
  files: readonly string[],
): NoticeContent | null =>
  files.length === 0
    ? null
    : {
        level: "warning",
        label: "Changes not yet proposed",
        message:
          "These changes exist only in your clone and would be lost. To keep them, copy the files outside your clone first.",
        items: files.map((file) => phrase`${machine(file)}`),
      };

export const releaseWithdrawalTitle = (name: string) =>
  `Withdraw ${name} from release`;

export const releaseWithdrawalChanges = (
  name: string,
  withdrawal: ItemWithdrawalEffect,
): Phrase => {
  switch (withdrawal.effect) {
    case "takes-out":
      return phrase`This takes ${named(name)} out of the next release on GitHub.`;
    case "reverts":
      return phrase`This takes the edit to ${named(name)} out of the next release on GitHub.`;
    case "brings-back":
      return phrase`This takes the deletion of ${named(name)} out of the next release on GitHub.`;
    case "renames-back":
      return phrase`This takes ${named(name)} out of the next release on GitHub. ${named(withdrawal.previousName)} returns to the next release.`;
  }
};

export const releaseWithdrawalStays = (
  type: HarnessPrimitiveType,
  pendingProposal: HarnessChange | null,
): Phrase =>
  withDeployedCopies(
    type,
    pendingProposal === null
      ? phrase`${CLONE_STAYS}`
      : pendingProposal === "deletion"
        ? phrase`${CLONE_STAYS} This deletion moves to Pending proposal.`
        : phrase`The ${ITEM_WORDS[type].noun} in your clone stays as it is. This ${pendingProposal} moves to Pending proposal.`,
  );

// Every pull request replaces the whole file, so no withdrawal is partial.
// The review read knows only the newest merged number, hence "including".
export const listReleaseWithdrawalChanges = (
  effect: NameWithdrawalEffect,
  mergedRequest: number | null,
): string => {
  const including =
    mergedRequest === null ? "" : `, including pull request #${mergedRequest}`;
  const out = `This takes every categories change merged since the latest release out of the next release on GitHub${including}.`;
  switch (effect) {
    case "takes-out":
      return `${out} The latest release has no categories, so the next release then has none either.`;
    case "reverts":
      return out;
    // Only a hand edit deletes the file: a pull request always writes one.
    case "brings-back":
      return "This takes the deletion of the categories file out of the next release on GitHub.";
  }
};

export const RELEASE_WITHDRAWAL_CHECKING = "Checking what GitHub holds…";

export const WITHDRAW_CHECK_FAILED_NOTICE = {
  level: "error",
  label: "Couldn't check your clone",
  message: `Select ${rereadLabel("Harness")}, then select ${WITHDRAW_PROPOSAL} again.`,
  detail: "Maestro couldn't compare your clone with the proposal branch.",
} as const satisfies NoticeContent;

export const releaseDescription = (version: string): Phrase =>
  phrase`This publishes ${NEXT_RELEASE} as ${machine(version)} on GitHub. Your targets keep their skills until you update them.`;

export const NO_CHANGE_SINCE_RELEASE =
  "No change has merged since the latest release.";

export const EMPTY_RELEASE_PLAN = {
  released: `${NO_CHANGE_SINCE_RELEASE} A proposed change can be released once its pull request is merged on GitHub.`,
  unreleased:
    "The next release doesn't contain skills or prompts yet. A skill or prompt can be released once its pull request is merged on GitHub.",
} as const;
