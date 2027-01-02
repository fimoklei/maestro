import type { BulkDeployReport, WriteReport } from "@maestro/core";
import type { HeldRow } from "../deploy-state/notice-copy";
import type { BulkDeployPlan } from "./plan-bulk-deploy";

/** A skill at the release a run deployed. */
export type SkillRelease = { name: string; version: string };

export type CurrentReport = Omit<BulkDeployReport, "attention"> & {
  attention: HeldRow[];
};

type RowAnswer = { name: string } & (
  | { kind: "landed"; version: string; unfinished: boolean }
  | { kind: "halfway" }
  | { kind: "refused"; why: Omit<HeldRow, "name" | "forceable"> }
);

/** Where Deploy skills stands once a target is chosen. */
export type BulkDeployRunState =
  | { phase: "choosing" }
  | {
      phase: "ran";
      plan: BulkDeployPlan;
      /** The newest answer to each row's own button. */
      rowAnswers: RowAnswer[];
      /** The Global folders, each skill as the last write that covers it read it. */
      latest: WriteReport | null;
    }
  | {
      /** Update target takes the dialog's place, priced with this skill (#955). */
      phase: "updating";
      add: string;
    };

export const ranWith = (plan: BulkDeployPlan): BulkDeployRunState => ({
  phase: "ran",
  plan,
  rowAnswers: [],
  latest: null,
});

export function readBackIn<Run extends BulkDeployRunState>(
  run: Run,
  report: WriteReport | undefined,
): Run {
  return run.phase === "ran" && report !== undefined
    ? { ...run, latest: readOver(run.latest, report) }
    : run;
}

function readOver(before: WriteReport | null, report: WriteReport) {
  if (before === null) return report;
  return {
    ...report,
    places: report.places.map((place) => {
      const read = new Set(place.skills.map((skill) => skill.name));
      const unread = before.places
        .filter(({ tool, path }) => tool === place.tool && path === place.path)
        .flatMap(({ skills }) => skills)
        .filter((skill) => !read.has(skill.name));
      return { ...place, skills: [...place.skills, ...unread] };
    }),
  };
}

function rowAnswer(name: string, answer: BulkDeployReport): RowAnswer {
  const landed = answer.deployed.find((row) => row.name === name);
  if (landed !== undefined) {
    return {
      name,
      kind: "landed",
      version: landed.version,
      unfinished: answer.unfinished === true,
    };
  }
  const held = answer.attention.find((row) => row.name === name);
  if (held !== undefined) {
    const { name: _name, forceable: _forceable, ...why } = held;
    return { name, kind: "refused", why };
  }
  const line = answer.failed.find(({ names }) => names.includes(name));
  if (line?.error === "deploy-incomplete") return { name, kind: "halfway" };
  const { names: _names, ...why } = line ?? {
    names: [],
    error: "deploy-not-started" as const,
  };
  return { name, kind: "refused", why };
}

const mayHaveWritten = (name: string, report: WriteReport | undefined) =>
  report?.places.some(({ skills }) =>
    skills.some((row) => row.name === name && row.state === "not-confirmed"),
  ) ?? false;

export function rowAnsweredIn(
  run: BulkDeployRunState,
  name: string,
  answer: BulkDeployReport,
): BulkDeployRunState {
  if (run.phase !== "ran") return run;
  const newest = rowAnswer(name, answer);
  return {
    ...(newest.kind === "refused" && !mayHaveWritten(name, answer.report)
      ? run
      : readBackIn(run, answer.report)),
    rowAnswers: [
      ...run.rowAnswers.filter((earlier) => earlier.name !== name),
      newest,
    ],
  };
}

export function footerAnsweredIn(
  run: BulkDeployRunState,
  answer: BulkDeployReport,
): BulkDeployRunState {
  const read = readBackIn(run, answer.report);
  return read.phase === "ran"
    ? {
        ...read,
        rowAnswers: read.rowAnswers.filter(({ kind }) => kind !== "refused"),
      }
    : read;
}

export function reportSince(
  report: BulkDeployReport,
  run: BulkDeployRunState,
): CurrentReport {
  return run.phase === "ran"
    ? run.rowAnswers.reduce(withAnswer, report)
    : report;
}

function withAnswer(report: CurrentReport, answer: RowAnswer): CurrentReport {
  const { name } = answer;
  if (answer.kind === "refused") {
    return {
      ...report,
      attention: report.attention.map((row) =>
        row.name === name
          ? {
              ...answer.why,
              name,
              forceable: row.forceable,
              copyReceipt: answer.why.copyReceipt ?? row.copyReceipt,
            }
          : row,
      ),
    };
  }
  const moved = {
    ...report,
    attention: report.attention.filter((row) => row.name !== name),
  };
  if (answer.kind === "halfway") {
    return {
      ...moved,
      failed: [...report.failed, { error: "deploy-incomplete", names: [name] }],
      unfinished: true,
    };
  }
  return {
    ...moved,
    deployed: [...report.deployed, { name, version: answer.version }],
    ...(answer.unfinished ? { unfinished: true } : {}),
  };
}
