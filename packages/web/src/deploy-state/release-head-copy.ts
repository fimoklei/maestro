// Every word a target's Release, Status hover card and pane state. Clock-injected.

import type {
  DeployedPrimitive,
  PendingOperation,
  PinnedPerSkill,
  ReleaseHead,
} from "@maestro/core";
import {
  DEPLOY_SKILL,
  REMOVE_SKILL,
  UPDATE_TARGET,
} from "../ui/control-labels";
import { ago, NOT_READ_YET } from "../ui/freshness";
import { type Copy, machine, type Phrase, phrase } from "../ui/phrase";
import {
  RETRY_UPDATE,
  UPDATE_INCOMPLETE,
  UPDATE_INCOMPLETE_REASON,
  UPDATE_INCOMPLETE_SENTENCE,
} from "./update-target-copy";

// A behind target's reason.
type Latest = ReturnType<typeof machine>;
type ChangesIn = (changed: number, selected: number, latest: Latest) => Copy;

const countedChanges: ChangesIn = (changed, selected, latest) =>
  changed === 0
    ? phrase`None of the ${selected} deployed skills changed in ${latest}.`
    : phrase`${changed} of ${selected} deployed skills changed in ${latest}.`;

const uncountedChanges: ChangesIn = (changed, _selected, latest) =>
  changed === 0
    ? phrase`No deployed skill changed in ${latest}.`
    : changed === 1
      ? phrase`A deployed skill changed in ${latest}.`
      : phrase`Deployed skills changed in ${latest}.`;

function reasonFrom(head: ReleaseHead, changesIn: ChangesIn): Copy {
  if (head.latestRelease === null) return LATEST_RELEASE_UNKNOWN;
  const latest = machine(head.latestRelease);
  if (head.changed === null) {
    return phrase`Changes in ${latest} couldn't be read.`;
  }
  return changesIn(head.changed, head.selected, latest);
}

function behindThen(
  head: ReleaseHead,
  changesIn: ChangesIn,
  step: (latest: Latest) => Copy,
): Copy {
  const reason = reasonFrom(head, changesIn);
  return head.latestRelease === null
    ? reason
    : phrase`${reason} ${step(machine(head.latestRelease))}`;
}

export const behindLine = (head: ReleaseHead): Copy =>
  behindThen(head, uncountedChanges, () => `Select ${UPDATE_TARGET}.`);

// The reason, then the control that moves the target (design.md → Disclosure).
export const behindCardLine = (head: ReleaseHead): Copy =>
  behindThen(
    head,
    countedChanges,
    (latest) =>
      phrase`Select ${UPDATE_TARGET} to move this target to ${latest}.`,
  );

/** A worse reading's reason on a Global that is behind. */
export const globalBehindLine = (reason: Copy, head: ReleaseHead): Copy =>
  phrase`${reason} Global is behind: ${reasonFrom(head, countedChanges)}`;

export const ON_LATEST_RELEASE = "On the latest release.";
export const LATEST_RELEASE_UNKNOWN = "Latest release couldn't be read.";

export function pinnedTagsLine(pinned: PinnedPerSkill): Phrase {
  const groups = pinned.map((group, index) => {
    const skills = index === 0 ? ` skill${group.skills === 1 ? "" : "s"}` : "";
    return phrase`${group.skills}${skills} at ${machine(group.release)}`;
  });
  return phrase`${groups.reduce((line, group) => phrase`${line}, ${group}`)}.`;
}

export const RELEASE_NOT_ADOPTED = `Release not adopted. Select ${REMOVE_SKILL} for each, then select ${DEPLOY_SKILL}.`;

export const RETRY_DEPLOY = "Retry deploy";
export const RETRY_REMOVAL = "Retry removal";
export const RETRY_LABELS: Record<PendingOperation["kind"], string> = {
  deploy: RETRY_DEPLOY,
  remove: RETRY_REMOVAL,
  update: RETRY_UPDATE,
};

/** An unfinished operation's notice heading, which is also its row's badge. */
export const UNFINISHED_HEADINGS: Record<PendingOperation["kind"], string> = {
  deploy: "Deploy incomplete",
  remove: "Removal incomplete",
  update: UPDATE_INCOMPLETE,
};

/** What an unfinished operation left, without its retry. */
export const UNFINISHED_REASONS: Record<PendingOperation["kind"], string> = {
  deploy: "Some deployed skills are missing from the target.",
  remove: "The skill's files are still in the target.",
  update: UPDATE_INCOMPLETE_REASON,
};

// Warning, not error: one control converges the files.
export function unfinishedOperationNotice(
  pending: {
    kind: "deploy" | "remove" | "update";
    release: string;
    desired?: readonly string[];
  },
  primitives: readonly DeployedPrimitive[] = [],
): { level: "warning"; label: string; message: Copy; detail?: Copy } {
  if (pending.kind === "update") {
    const desired = pending.desired ?? [];
    const landed = desired.filter((name) =>
      primitives.some(
        (primitive) =>
          primitive.name === name && primitive.version === pending.release,
      ),
    ).length;
    return {
      level: "warning",
      label: UNFINISHED_HEADINGS.update,
      message: UPDATE_INCOMPLETE_SENTENCE,
      ...(desired.length === 0
        ? {}
        : {
            detail: phrase`Update to ${machine(pending.release)} incomplete: ${landed} of ${desired.length} skills now use this release.`,
          }),
    };
  }
  return pending.kind === "deploy"
    ? {
        level: "warning",
        label: UNFINISHED_HEADINGS.deploy,
        message: phrase`${UNFINISHED_REASONS.deploy} Select ${RETRY_DEPLOY} to deploy release ${machine(pending.release)} again.`,
      }
    : {
        level: "warning",
        label: UNFINISHED_HEADINGS.remove,
        message: `${UNFINISHED_REASONS.remove} Select ${RETRY_REMOVAL} to run the same removal again.`,
      };
}

export const extraFilesFact = (count: number): string =>
  `${count} file${count === 1 ? "" : "s"}`;

export function changedFact(head: ReleaseHead): string | null {
  if (head.changed === null) return "Couldn't be read";
  if (head.latestRelease === null || head.latestRelease === head.release) {
    return null;
  }
  return `${head.changed} of ${head.selected} skills`;
}

export const latestReleaseFact = (head: ReleaseHead | undefined) =>
  head?.latestRelease && head.latestRelease !== head.release
    ? head.latestRelease
    : null;

export function comparedFact(head: ReleaseHead, now: Date): string {
  const since = head.comparedAt === null ? null : ago(head.comparedAt, now);
  return since === null ? NOT_READ_YET : `Read ${since}`;
}

/**
 * A Deploy-state target's Compared age: the screen's oldest reading, as band 2
 * dates it, so one screen never shows two ages for one target.
 */
export const screenComparedFact = (
  head: ReleaseHead,
  compared: string | null,
) => (head.comparedAt === null || compared === null ? NOT_READ_YET : compared);

const COPY_CHIPS = {
  "local-edits": {
    label: "Local edits",
    hint: "Files changed after deployment.",
  },
  "edits-in-harness": {
    label: "Edits in your clone",
    hint: "Your clone of the Harness contains these edits, but the latest release doesn't.",
  },
  "hand-made-folder": {
    label: "Hand-made skill folder",
    hint: "A folder Maestro didn't create already uses this skill's name. Deploys, updates and removals on this target are refused until you rename the folder or move it out of the skills folder.",
  },
  unverified: {
    label: "Unverified",
    hint: "The deployment record can't check this copy.",
  },
} satisfies Record<
  NonNullable<DeployedPrimitive["copy"]>,
  { label: string; hint: string }
>;

export const copyChipText = (copy: NonNullable<DeployedPrimitive["copy"]>) =>
  COPY_CHIPS[copy];
