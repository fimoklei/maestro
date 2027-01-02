import type {
  HarnessFreshness,
  HarnessStage,
  HarnessStageRead,
  HarnessStageRow,
  HarnessState,
} from "@maestro/core";
import { NOT_RELEASED_YET } from "../ui/band-copy";
import { freshnessLine, OFFLINE, READ_FAILED } from "../ui/freshness";
import type { NoticeContent } from "../ui/notice";
import { type Copy, machine, phrase } from "../ui/phrase";
import type { ReadSummary } from "../ui/screen-status-model";
import { CATEGORIES_NAME } from "./item-words";
import { NOTHING_TO_RELEASE } from "./notice-copy";
import { STAGE_NAMES } from "./stage-copy";

// The stage header's meta slot carries at most one reading, never two (#838),
// and never a routine read age: null where a successful read has nothing to name (#1218).
export type StageSection = {
  stage: HarnessStage;
  title: string;
  meta: Copy | null;
  comparedWith: Copy | null;
  read: HarnessStageRead;
};

const STATUS_UNKNOWN = "Status unknown";

const proposalMeta = (read: HarnessStageRead): string | null =>
  read.outcome === "read" ? null : STATUS_UNKNOWN;

const reviewMeta = (read: HarnessStageRead): string | null => {
  if (read.outcome === "unavailable") {
    return "Review status unavailable";
  }
  if (read.outcome === "unknown") {
    return "Review status unknown";
  }
  return null;
};

const releaseComparison = ({
  stages,
  latestRelease,
}: HarnessState): Pick<StageSection, "meta" | "comparedWith"> => {
  if (stages.release.outcome !== "read" || !latestRelease.known) {
    return { meta: STATUS_UNKNOWN, comparedWith: null };
  }
  const { version } = latestRelease;
  return version === null
    ? { meta: NOT_RELEASED_YET, comparedWith: null }
    : {
        meta: null,
        comparedWith: phrase`Compared with ${machine(version)}`,
      };
};

const namedRead = (read: HarnessStageRead): HarnessStageRead =>
  read.outcome === "read"
    ? {
        ...read,
        rows: read.rows.map((row) =>
          row.type === "categories" ? { ...row, name: CATEGORIES_NAME } : row,
        ),
      }
    : read;

/** The read with the categories list under its Name; core names it by its type. */
export const withListNames = (state: HarnessState): HarnessState => ({
  ...state,
  stages: {
    proposal: namedRead(state.stages.proposal),
    review: namedRead(state.stages.review),
    release: namedRead(state.stages.release),
  },
});

// The three stages in journey order. A confirmed empty stage still comes back;
// the view drops it.
export const stageSections = (state: HarnessState): StageSection[] =>
  [
    {
      stage: "pending-proposal" as const,
      read: state.stages.proposal,
      meta: proposalMeta(state.stages.proposal),
      comparedWith: null,
    },
    {
      stage: "pending-review" as const,
      read: state.stages.review,
      meta: reviewMeta(state.stages.review),
      comparedWith: null,
    },
    {
      stage: "pending-release" as const,
      read: state.stages.release,
      ...releaseComparison(state),
    },
  ].map((section) => ({ ...section, title: STAGE_NAMES[section.stage] }));

// Counts, never statuses: the row itself states why it is where it is (#868).
const harnessAnnouncement = (state: HarnessState, now: Date): string => {
  const stages = stageSections(state).map((section) => {
    if (section.read.outcome !== "read") {
      return `${section.title} wasn't read.`;
    }
    const count = section.read.rows.length;
    if (count === 0) {
      return `${section.title} has no changes.`;
    }
    return `${section.title} has ${count} change${count === 1 ? "" : "s"}.`;
  });
  const line = freshnessLine(
    {
      readAt: [state.freshness.lastFetchedAt],
      outcome: state.freshness.outcome,
    },
    now,
  );
  return `${stages.join(" ")} ${line}.`;
};

export const harnessSummary = (
  state: HarnessState,
  now: Date,
): ReadSummary => ({
  key: stageSections(state)
    .map((section) =>
      section.read.outcome === "read" ? section.read.rows.length : "?",
    )
    .join(" "),
  text: harnessAnnouncement(state, now),
});

// `offline` and `fetch-failed` are the two no-answer classes, and only they
// close Release: a plan off a picture the remote never answered for could
// publish a delta that has already moved (#519).
export const releaseEnabled = (freshness: HarnessFreshness): boolean =>
  freshness.outcome !== "offline" && freshness.outcome !== "fetch-failed";

/**
 * Why Create a release cannot open the plan, in the band's own words or the
 * stale status notice's heading; null when it can.
 */
export const releaseCause = ({
  freshness,
  staleNotice,
  nothingToRelease,
}: {
  freshness: HarnessFreshness;
  /** The stale status notice, when the screen shows it. */
  staleNotice: NoticeContent | null;
  nothingToRelease: boolean;
}): string | null => {
  if (!releaseEnabled(freshness)) {
    return (
      staleNotice?.label ??
      (freshness.outcome === "offline" ? OFFLINE : READ_FAILED)
    );
  }
  return nothingToRelease ? NOTHING_TO_RELEASE : null;
};

export type InFlightItem = Pick<HarnessStageRow, "type" | "name">;

export const inFlightItems = (
  read: HarnessStageRead | undefined,
): InFlightItem[] =>
  read?.outcome === "read"
    ? read.rows
        .filter((row) =>
          (row.alsoIn ?? []).some(
            (stage) =>
              stage === "pending-review" || stage === "pending-proposal",
          ),
        )
        .map(({ type, name }) => ({ type, name }))
    : [];
