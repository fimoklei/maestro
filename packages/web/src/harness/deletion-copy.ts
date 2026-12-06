import type { HarnessPrimitiveType } from "@maestro/core";
import { NEXT_RELEASE } from "../ui/band-copy";
import { DELETE_LABEL, PROPOSE_CHANGE } from "../ui/control-labels";
import type { NoticeContent } from "../ui/notice";
import { named, type Phrase, phrase } from "../ui/phrase";
import type { LocalDeletionContext } from "./local-deletion-copy";

// The Delete dialog's words for one type. A prompt is one file and deploys to
// no target, so its sentences name a file and no targets.
type DeletionWording = {
  label: string;
  inClone: (name: string) => Phrase;
  localOnly: (name: string) => Phrase;
  proposes: Phrase;
  // What still holds the item while the deletion waits for review.
  keeps: (name: string) => Phrase;
  uncommittedDetail: Phrase;
};

export const targetsKeepSkills = (count: number): string =>
  count === 1
    ? "Your targets keep the skill until you update the targets to the new release."
    : "Your targets keep the skills until you update the targets to the new release.";

export const DELETION_COPY: Record<HarnessPrimitiveType, DeletionWording> = {
  skill: {
    label: DELETE_LABEL.skill,
    inClone: (name) =>
      phrase`${DELETE_LABEL.skill} removes the ${named(name)} folder from your clone of the Harness. The skill stays in the Harness and in your targets.`,
    localOnly: (name) =>
      phrase`${DELETE_LABEL.skill} removes the folder from disk. No other copy of ${named(name)} exists.`,
    proposes: phrase`${DELETE_LABEL.skill} proposes this deletion to the Harness for review.`,
    keeps: () => phrase`${targetsKeepSkills(1)}`,
    uncommittedDetail: phrase`The skill's files in your clone of the Harness differ from its last commit.`,
  },
  prompt: {
    label: DELETE_LABEL.prompt,
    inClone: (name) =>
      phrase`${DELETE_LABEL.prompt} removes the ${named(name)} file from your clone of the Harness. The prompt stays in the Harness.`,
    localOnly: (name) =>
      phrase`${DELETE_LABEL.prompt} removes the file from disk. No other copy of ${named(name)} exists.`,
    proposes: phrase`${DELETE_LABEL.prompt} proposes this deletion to the Harness for review.`,
    keeps: (name) => phrase`${named(name)} is kept until the next release.`,
    uncommittedDetail: phrase`The prompt file in your clone of the Harness differs from its last commit.`,
  },
};

export const deletionTitle = (name: string) => `Delete ${name}`;

export const NEXT_RELEASE_COMMIT_FACT = "Next release commit";

// Says what the confirmation-stale notice does (#885).
export const NEXT_RELEASE_COMMIT_HINT = `If ${NEXT_RELEASE} changes before you confirm, nothing is pushed.`;

// Where the dialog opened: only the Harness screen has Propose change.
export const deleteFromHarness = (
  screen: LocalDeletionContext["screen"],
): Phrase =>
  screen === "harness"
    ? phrase`To also delete it from the Harness, select ${PROPOSE_CHANGE}.`
    : phrase`To also delete it from the Harness, select ${PROPOSE_CHANGE} on the Harness screen.`;

export const uncommittedNotice = (
  type: HarnessPrimitiveType,
  name: string,
): NoticeContent => ({
  level: "warning",
  label: `Uncommitted changes in ${name}`,
  message: `${DELETION_COPY[type].label} discards them. To keep them, commit them in your Git tool first.`,
  detail: DELETION_COPY[type].uncommittedDetail,
});

// Several Contributors share one proposal branch, so the request may be a
// teammate's, or an app's.
export const openRequestNotice = (
  type: HarnessPrimitiveType,
  name: string,
  request: { number: number; author: string } | null,
): NoticeContent | null =>
  request === null
    ? null
    : {
        level: "warning",
        label: `Pull request #${request.number} will delete ${name} instead`,
        message: phrase`${named(request.author)} opened it to propose changes to ${named(name)}. ${DELETION_COPY[type].label} replaces those changes with the deletion.`,
      };
