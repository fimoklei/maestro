import type { HarnessStageRow } from "@maestro/core";

export const SCENARIO_CATALOG: { name: string; summary: string }[];

export const SCENARIO_NAMES: string[];

export function parseScenarioArg(argv: readonly string[]): string[] | null;

export function parseReleaseArg(argv: readonly string[]): string | null;

export interface CockpitPrimitive {
  type: "skill";
  name: string;
  version: string;
  copy?: "local-edits" | "unverified" | "hand-made-folder" | "edits-in-harness";
}

export interface CockpitRead {
  deployState: {
    primitives: CockpitPrimitive[];
    skipped: { reason: string }[];
    releaseHead?: { release: string; latestRelease: string | null };
    pinnedPerSkill?: { release: string; skills: number }[];
    pendingOperation?: {
      kind: "deploy" | "remove" | "update";
      release: string;
      desired: string[];
    };
  } | null;
  drift:
    | { behind: { name: string; reading: string; latest?: string }[] }
    | { ok: false; reason?: string };
  preview?: {
    changed: { name: string }[];
    removed: string[];
    newInRelease: { name: string }[];
  };
  localEdits?: {
    name: string;
    refusal: string | null;
    undoesNewerSince?: string;
  }[];
}

export interface GlobalCockpitRead {
  deployState: {
    primitives: CockpitPrimitive[];
    folders: {
      path: string;
      tool: "claude" | "codex";
      detected: boolean;
      former?: true;
      primitives: CockpitPrimitive[];
      missing?: string[];
      notUpdated?: {
        targetRelease: string;
        copies: { name: string; stillAt: string | null }[];
      };
      strayCopies?: { name: string; atRelease: boolean }[];
    }[];
    skipped: { reason: string }[];
    otherOrigins: string[];
    releaseHead?: { release: string; latestRelease: string | null };
    pinnedPerSkill?: { release: string; skills: number }[];
    pendingOperation?: {
      kind: "deploy" | "remove" | "update";
      release: string;
      desired: string[];
    };
  };
  drift: CockpitRead["drift"];
}

export interface FolderCounts {
  missing: number;
  notUpdated: number;
  localEdits: number;
}

export interface FolderReading {
  word: string | null;
  counts: FolderCounts;
}

export interface UnwrittenFolder {
  former: boolean;
  copies: number;
  differing: number;
}

export interface CockpitReading {
  status: string | null;
  release: string | null;
  notice: string | null;
  skills: Record<string, string>;
  folders?: Record<string, FolderReading>;
  unwritten?: Record<string, UnwrittenFolder>;
  preview?: { changed: string[]; removed: string[]; newInRelease: string[] };
  imports?: Record<string, string>;
}

export function readCockpit(read: CockpitRead): CockpitReading;

export function readGlobalCockpit(read: GlobalCockpitRead): CockpitReading & {
  folders: Record<string, FolderReading>;
  unwritten: Record<string, UnwrittenFolder>;
};

export interface ScenarioExpectation {
  status?: string;
  release?: string;
  notice?: string;
  skills?: Record<string, string>;
  preview?: { changed?: string[]; removed?: string[]; newInRelease?: string[] };
  imports?: Record<string, string>;
  folders?: Record<string, FolderReading>;
  unwritten?: Record<string, UnwrittenFolder>;
}

export function scenarioMismatch(
  scenario: { name: string; expect: ScenarioExpectation },
  repoPath: string,
  observed: CockpitReading,
): string | null;

export type HarnessReadRow = Pick<
  HarnessStageRow,
  "type" | "name" | "change" | "restorable"
>;

export interface HarnessRead {
  releaseState: string;
  stages: Record<
    "proposal" | "release",
    | { outcome: "read"; rows: HarnessReadRow[] }
    | { outcome: "unknown" | "unavailable" }
  >;
}

export function harnessMismatch(read: HarnessRead): string | null;

export function harnessEmptyMismatch(read: {
  stages: Record<
    string,
    | { outcome: "read"; rows: readonly unknown[] }
    | { outcome: "unknown" | "unavailable" }
  >;
}): string | null;

export function harnessOfflineMismatch(read: {
  freshness?: { outcome: string | null };
}): string | null;

export function unprefixedHashes(lockfileText: string): string[];

export function releaseMirrorProblem(input: {
  expected: Record<string, string>;
  mirrored: Record<string, string>;
}): string | null;
