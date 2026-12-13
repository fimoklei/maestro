import type { InFlightLocks } from "../deploy/in-flight-locks";
import { isValidSkillSlug } from "../deploy/package-ref";
import type { CopyTreeFsPort } from "../filesystem/copy-tree-fs";
import type { PrimitiveRef } from "./harness-primitive";
import { inspectPrimitiveEntry } from "./harness-primitive-dir";
import type { HarnessStages } from "./harness-stages";
import type { HarnessGitPort, WorktreeAmbiguity } from "./read-harness-state";
import { type ReplaceEffect, replaceEffect } from "./replace-effect";
import {
  type ReplaceDeps,
  type ReplaceOutcome,
  replaceFromCommit,
} from "./replace-from-commit";

export type DiscardChangeError =
  | "not-configured"
  | "invalid-skill"
  | WorktreeAmbiguity
  | "no-answer"
  | "already-proposed"
  | "nothing-to-discard"
  | "confirmation-stale"
  | "destination-unsafe"
  | "destination-unreadable"
  | "discard-in-progress"
  | "discard-failed";

export type DiscardChangeResult =
  | { ok: true; name: string }
  | { ok: false; error: DiscardChangeError };

export type DiscardEffect = Extract<ReplaceEffect, "replaced">;

type DiscardCheckError = Exclude<
  DiscardChangeError,
  "confirmation-stale" | "discard-in-progress" | "discard-failed"
>;

export type DiscardCheckResult =
  | { ok: true; effect: DiscardEffect }
  | { ok: false; error: DiscardCheckError };

type DiscardRead =
  | {
      ok: true;
      rowTree: string | null;
      nextReleaseTree: string | undefined;
      commit: string;
      atCommit: NonNullable<
        Awaited<ReturnType<HarnessGitPort["readPrimitives"]>>
      >;
      effect: ReplaceEffect | null;
    }
  | { ok: false; error: DiscardCheckError };

const DISCARD_ERROR: Record<
  Exclude<ReplaceOutcome, "replaced">,
  DiscardChangeError
> = {
  "destination-unsafe": "destination-unsafe",
  "destination-unreadable": "destination-unreadable",
  failed: "discard-failed",
};

export class DiscardChange {
  private readonly deps: {
    resolveRoot: () => Promise<string | undefined>;
    readStages: () => Promise<HarnessStages | null>;
    fs: ReplaceDeps["fs"];
    copyFs: Pick<
      CopyTreeFsPort,
      "createStagingDir" | "movePath" | "removePath"
    >;
    git: Pick<
      HarnessGitPort,
      | "readWorktreeAmbiguity"
      | "readFacts"
      | "readPrimitives"
      | "writePrimitiveInto"
    >;
    locks: InFlightLocks;
  };

  constructor(deps: DiscardChange["deps"]) {
    this.deps = deps;
  }

  async check(ref: PrimitiveRef): Promise<DiscardCheckResult> {
    if (!isValidSkillSlug(ref.name)) {
      return { ok: false, error: "invalid-skill" };
    }
    const root = await this.deps.resolveRoot();
    if (root === undefined) {
      return { ok: false, error: "not-configured" };
    }
    const read = await this.read(root, ref);
    if (!read.ok) {
      return read;
    }
    return read.effect === "replaced"
      ? { ok: true, effect: read.effect }
      : { ok: false, error: "nothing-to-discard" };
  }

  async execute(
    ref: PrimitiveRef,
    seenRemoteTree: string,
    seenEffect: DiscardEffect,
  ): Promise<DiscardChangeResult> {
    if (!isValidSkillSlug(ref.name)) {
      return { ok: false, error: "invalid-skill" };
    }
    const root = await this.deps.resolveRoot();
    if (root === undefined) {
      return { ok: false, error: "not-configured" };
    }
    const run = await this.deps.locks.run(root, () =>
      this.discard(root, ref, seenRemoteTree, seenEffect),
    );
    return run.ok ? run.value : { ok: false, error: "discard-in-progress" };
  }

  private async discard(
    root: string,
    ref: PrimitiveRef,
    seenRemoteTree: string,
    seenEffect: DiscardEffect,
  ): Promise<DiscardChangeResult> {
    const read = await this.read(root, ref);
    if (!read.ok) {
      return read;
    }
    if (
      read.rowTree !== seenRemoteTree ||
      read.nextReleaseTree !== seenRemoteTree ||
      read.effect !== seenEffect
    ) {
      return { ok: false, error: "confirmation-stale" };
    }
    const replaced = await replaceFromCommit(this.deps, {
      root,
      commit: read.commit,
      atCommit: read.atCommit,
      refs: [ref],
    });
    return replaced === "replaced"
      ? { ok: true, name: ref.name }
      : { ok: false, error: DISCARD_ERROR[replaced] };
  }

  private async read(root: string, ref: PrimitiveRef): Promise<DiscardRead> {
    const ambiguity = await this.deps.git.readWorktreeAmbiguity(root);
    if (ambiguity !== null) {
      return { ok: false, error: ambiguity };
    }

    const entry = await inspectPrimitiveEntry(this.deps.fs, root, ref);
    if (entry.kind === "unsafe") {
      return { ok: false, error: "destination-unsafe" };
    }

    const stages = await this.deps.readStages();
    if (stages === null || stages.proposal.outcome !== "read") {
      return { ok: false, error: "no-answer" };
    }
    const isRef = (each: { type: string; name: string }) =>
      each.type === ref.type && each.name === ref.name;
    const row = stages.proposal.rows.find(isRef);
    const inReview =
      stages.review.outcome === "read" && stages.review.rows.some(isRef);
    if (row?.status === "new-local-work" || (row === undefined && inReview)) {
      return { ok: false, error: "already-proposed" };
    }
    if (row?.status !== "not-yet-proposed" || row.change === "deletion") {
      return { ok: false, error: "nothing-to-discard" };
    }

    const commit = (await this.deps.git.readFacts(root)).defaultBranchCommit;
    const atCommit =
      commit === null ? null : await this.deps.git.readPrimitives(root, commit);
    if (commit === null || atCommit === null) {
      return { ok: false, error: "no-answer" };
    }

    if (entry.kind === "unreadable") {
      return { ok: false, error: "destination-unreadable" };
    }
    const held = atCommit.find(isRef);
    return {
      ok: true,
      rowTree: row.remoteTree,
      nextReleaseTree: held?.hash,
      commit,
      atCommit,
      effect: replaceEffect({
        nextRelease: held !== undefined,
        clone: entry.kind === "plain",
      }),
    };
  }
}
