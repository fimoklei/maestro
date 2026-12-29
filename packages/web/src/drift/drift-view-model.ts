// The one owner of drift status in `web`; forTool narrows per tool.

import type {
  DeployedPrimitive,
  ReadDriftEntry,
  ReleaseHead,
} from "@maestro/core";
import type { UseQueryResult } from "@tanstack/react-query";
import type { DeployedView } from "../deploy-state/deployed-view";
import type { DriftResponse } from "./use-drift";

// "up-to-date" only ever comes from a check that ran.
export type DriftStatus =
  | "behind"
  // A newer release exists but this skill's content did not move; not drift.
  | "older-tag"
  // Deployed name is gone from the latest release: no update destination.
  | "no-longer-released"
  | "up-to-date"
  | "unknown"
  | "unverified"
  // The check hung and was stopped; reads as unknown, with its own hint.
  | "timed-out"
  | "pending";

// "foreign" is never produced by rollUp: a caller derives it from `empty` plus
// the lockfile's unattributed origins (#655).
export type TargetDriftIndicator =
  | "ok"
  // An entry on disk the user has to fix — outranks every drift reading, since
  // a target holding one is neither empty nor in sync (#358).
  | "attention"
  | "drift"
  | "empty"
  | "foreign"
  | "unknown"
  | "unverified"
  | "pending";

type SyncedState = "synced" | "not-synced";

type DriftView =
  | { status: "pending" }
  | { status: "unknown" }
  | { status: "unverified" }
  | { status: "timed-out" }
  | { status: "ready"; behind: ReadDriftEntry[] };

export const lagsPin = (status: DriftStatus): boolean =>
  status === "behind" || status === "older-tag";

export interface DriftViewModel {
  skillStatus(name: string): DriftStatus;
  /** The whole check hung and was stopped. */
  timedOut: boolean;
  checkRan: boolean;
  latest(name: string): string | undefined;
  targetIndicator(deployed: DeployedView): TargetDriftIndicator;
  driftCount(deployed: DeployedView): number;
  // Behind names not deployed here — surfaced, never dropped.
  orphanBehind(deployedNames: string[]): string[];
  syncedState(
    deployed: DeployedPrimitive[] | undefined,
    skillName: string,
  ): SyncedState;
  forTool(names: string[]): DriftViewModel;
}

export function driftViewModel(
  query: Pick<UseQueryResult<DriftResponse>, "data" | "isError">,
  releaseHead?: ReleaseHead,
): DriftViewModel {
  return fromDriftView(mapDriftQuery(query), releaseHead);
}

function mapDriftQuery(
  query: Pick<UseQueryResult<DriftResponse>, "data" | "isError">,
): DriftView {
  if (query.isError) {
    return { status: "unknown" };
  }
  if (query.data === undefined) {
    return { status: "pending" };
  }
  // { ok: false } means the check could not run: unknown, never up-to-date.
  if ("behind" in query.data) {
    return { status: "ready", behind: query.data.behind };
  }
  if (query.data.reason === "unverified") {
    return { status: "unverified" };
  }
  if (query.data.reason === "timed-out") {
    return { status: "timed-out" };
  }
  return { status: "unknown" };
}

type SkillReading = { status: DriftStatus; latest?: string };

function readingFromCheck(view: DriftView, name: string): SkillReading {
  if (view.status !== "ready") {
    return { status: view.status };
  }
  const entry = view.behind.find((each) => each.name === name);
  return entry === undefined
    ? { status: "up-to-date" }
    : { status: entry.reading, latest: entry.latest };
}

function readingFromHead(
  view: DriftView,
  head: ReleaseHead,
  name: string,
): SkillReading {
  const moved = (status: DriftStatus): SkillReading => ({
    status,
    ...(head.latestRelease === null ? {} : { latest: head.latestRelease }),
  });
  if (head.absentSkills?.includes(name)) {
    return moved("no-longer-released");
  }
  if (head.changedSkills?.includes(name)) {
    return moved("behind");
  }
  if (view.status !== "ready") {
    return { status: view.status };
  }
  if (head.changedSkills !== undefined) {
    return { status: "up-to-date" };
  }
  const checked = readingFromCheck(view, name);
  return checked.status === "up-to-date" || checked.status === "older-tag"
    ? { status: "unknown" }
    : checked;
}

function fromDriftView(
  view: DriftView,
  releaseHead: ReleaseHead | undefined,
): DriftViewModel {
  const readingOf = (name: string): SkillReading =>
    releaseHead === undefined
      ? readingFromCheck(view, name)
      : readingFromHead(view, releaseHead, name);

  const skillStatus = (name: string): DriftStatus => readingOf(name).status;

  const latest = (name: string): string | undefined => readingOf(name).latest;

  // Confirmed-empty wins over any drift reading; skipped-only entries aren't empty.
  const rollUp = (
    deployed: DeployedView,
  ): { state: TargetDriftIndicator; behindCount: number } => {
    if (deployed.status === "ready" && deployed.attentionCount > 0) {
      return { state: "attention", behindCount: 0 };
    }
    if (
      deployed.status === "ready" &&
      deployed.names.length === 0 &&
      deployed.skippedCount === 0
    ) {
      return { state: "empty", behindCount: 0 };
    }
    switch (view.status) {
      case "pending":
        return { state: "pending", behindCount: 0 };
      case "unknown":
      case "timed-out":
        return { state: "unknown", behindCount: 0 };
      case "unverified":
        return { state: "unverified", behindCount: 0 };
      case "ready":
        switch (deployed.status) {
          case "pending":
            return { state: "pending", behindCount: 0 };
          case "unknown":
            return { state: "unknown", behindCount: 0 };
          case "ready": {
            const statuses = [...new Set(deployed.names)].map(skillStatus);
            const hasNoLongerReleased =
              !deployed.followsRelease &&
              statuses.includes("no-longer-released");
            if (hasNoLongerReleased) {
              return { state: "attention", behindCount: 0 };
            }
            // Moved skills only: orphan-behind and a lagging pin never flip "drift".
            const behindCount = statuses.filter(
              (status) => status === "behind",
            ).length;
            if (behindCount > 0) {
              return { state: "drift", behindCount };
            }
            const latestReleaseUnread = releaseHead?.latestRelease === null;
            return {
              state: latestReleaseUnread ? "unknown" : "ok",
              behindCount,
            };
          }
        }
    }
  };

  const targetIndicator = (deployed: DeployedView): TargetDriftIndicator =>
    rollUp(deployed).state;

  const driftCount = (deployed: DeployedView): number =>
    rollUp(deployed).behindCount;

  const orphanBehind = (deployedNames: string[]): string[] => {
    if (view.status !== "ready") {
      return [];
    }
    const deployed = new Set(deployedNames);
    return view.behind
      .filter((entry) => entry.reading === "behind")
      .map((entry) => entry.name)
      .filter((name) => !deployed.has(name));
  };

  const syncedState = (
    deployed: DeployedPrimitive[] | undefined,
    skillName: string,
  ): SyncedState => {
    if (!deployed?.some((primitive) => primitive.name === skillName)) {
      return "not-synced";
    }
    return skillStatus(skillName) === "up-to-date" ? "synced" : "not-synced";
  };

  const forTool = (names: string[]): DriftViewModel => {
    if (view.status !== "ready") {
      return fromDriftView(view, releaseHead);
    }
    const wanted = new Set(names);
    return fromDriftView(
      {
        status: "ready",
        behind: view.behind.filter((entry) => wanted.has(entry.name)),
      },
      releaseHead,
    );
  };

  return {
    skillStatus,
    timedOut: view.status === "timed-out",
    checkRan: view.status === "ready",
    latest,
    targetIndicator,
    driftCount,
    orphanBehind,
    syncedState,
    forTool,
  };
}
