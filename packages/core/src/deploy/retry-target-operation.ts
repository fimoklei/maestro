import type { ToolPresencePort } from "../tools/tool-presence-port";
import {
  deploymentReceiptField,
  type SelectionError,
  type SelectionWriter,
} from "./apply-selection";
import type {
  DeployedCleanupPort,
  DeployedContentPort,
  DeployTarget,
  LinkedDestination,
} from "./deploy-skill";
import { discardDroppedCopies } from "./discard-dropped-copies";
import { GLOBAL_LOCK_KEY, type InFlightLocks } from "./in-flight-locks";
import {
  type CopyBlock,
  handMadeField,
  handMadeMet,
  LocalCopyGuard,
  linkedField,
  linkedMet,
} from "./local-copy-guard";
import type { PlaceReader } from "./place-reading";
import { SelectionWritePlan } from "./selection-write-plan";
import { targetInForm } from "./target-in-form";
import type { TargetOperation, TargetOperationKind } from "./target-operation";
import {
  reportWrite,
  type WriteReport,
  writtenEverywhere,
} from "./write-report";

export type PendingOperation = {
  kind: TargetOperationKind;
  release: string;
  desired: readonly string[];
};

export type RetryTargetOperationError =
  | "repo-not-registered"
  | "nothing-to-retry"
  | "retry-in-progress"
  | "deployed-diverged-from-lock"
  | "deployed-unverifiable"
  | "deployed-unreadable"
  | "lockfile-malformed"
  | "destination-symlinked"
  | "hand-made-skill-folder"
  | "manifest-not-recognised"
  | "manifest-legacy-entry"
  | "deployment-receipt-refused"
  | "retry-incomplete"
  | "retry-timed-out"
  | "retry-failed";

export type RetryTargetOperationResult =
  | {
      ok: true;
      completed: PendingOperation;
      report?: WriteReport;
      landed: readonly string[];
    }
  | {
      ok: false;
      error: RetryTargetOperationError;
      linked?: LinkedDestination;
      handMade?: readonly string[];
      deploymentReceipt?: string;
      copyReceipt?: string;
    };

const COPY_ERRORS: Record<CopyBlock, RetryTargetOperationError> = {
  linked: "destination-symlinked",
  "hand-made": "hand-made-skill-folder",
  "local-edits": "deployed-diverged-from-lock",
  unverified: "deployed-unverifiable",
  unreadable: "deployed-unreadable",
  "lockfile-malformed": "lockfile-malformed",
};

const RUN_ERRORS: Record<SelectionError, RetryTargetOperationError> = {
  "manifest-not-recognised": "manifest-not-recognised",
  "manifest-legacy-entry": "manifest-legacy-entry",
  "destination-symlinked": "destination-symlinked",
  "hand-made-skill-folder": "retry-failed",
  "deployment-receipt-refused": "deployment-receipt-refused",
  "apply-incomplete": "retry-incomplete",
  "apply-timed-out": "retry-timed-out",
  "apply-failed": "retry-failed",
};

export class RetryTargetOperation {
  private readonly deps: {
    platform: NodeJS.Platform;
    registry: { isRegistered(path: string): Promise<boolean> };
    selection: SelectionWriter;
    deployedCleanup: DeployedCleanupPort;
    copyGuard?: Pick<LocalCopyGuard, "check" | "admits">;
    deployedContent: Pick<
      DeployedContentPort,
      | "readLockfile"
      | "classify"
      | "contentDigest"
      | "linkedDestination"
      | "handMadeFolders"
    >;
    toolPresence: ToolPresencePort;
    canonicalPath: (path: string) => Promise<string>;
    locks: InFlightLocks;
    outcomes: Pick<PlaceReader, "read">;
  };

  private readonly copyGuard: Pick<LocalCopyGuard, "check" | "admits">;
  private readonly plan: SelectionWritePlan;

  constructor(deps: RetryTargetOperation["deps"]) {
    this.deps = deps;
    this.copyGuard =
      deps.copyGuard ?? new LocalCopyGuard({ content: deps.deployedContent });
    this.plan = new SelectionWritePlan(this.copyGuard);
  }

  async pending(target: DeployTarget): Promise<PendingOperation | null> {
    const record = await this.deps.selection
      .pending(await this.keyFor(target))
      .catch(() => null);
    return record === null ? null : summarise(record);
  }

  async execute(typed: {
    target: DeployTarget;
    confirmedCopyReceipt?: string;
  }): Promise<RetryTargetOperationResult> {
    const input = {
      ...typed,
      target: targetInForm(typed.target, this.deps.platform),
    };
    if (
      input.target.kind === "repo" &&
      !(await this.deps.registry.isRegistered(input.target.repoPath))
    ) {
      return { ok: false, error: "repo-not-registered" };
    }
    let key: string;
    try {
      key = await this.keyFor(input.target);
    } catch {
      return { ok: false, error: "retry-failed" };
    }
    const run = await this.deps.locks.run(key, () =>
      this.retryUnderLock(input, key),
    );
    return run.ok ? run.value : { ok: false, error: "retry-in-progress" };
  }

  private async keyFor(target: DeployTarget): Promise<string> {
    return target.kind === "repo"
      ? await this.deps.canonicalPath(target.repoPath)
      : GLOBAL_LOCK_KEY;
  }

  private async retryUnderLock(
    input: { target: DeployTarget; confirmedCopyReceipt?: string },
    key: string,
  ): Promise<RetryTargetOperationResult> {
    try {
      const record = await this.deps.selection.pending(key);
      if (record === null) {
        return { ok: false, error: "nothing-to-retry" };
      }
      await this.deps.selection.settleSetAside(input.target, record);
      const tools = record.tools ?? undefined;
      const scope = { write: record.kind, target: input.target } as const;
      const setAsideFolders = this.deps.selection.setAsideFolders(
        input.target,
        record,
      );
      const admitted = await this.plan.read(
        {
          ...scope,
          current: record.previous,
          desired: record.desired,
          release: record.release,
          setAsideFolders,
          ...(tools === undefined ? {} : { tools }),
        },
        input.confirmedCopyReceipt,
      );
      if (!admitted.ok) {
        const { refusal } = admitted;
        return {
          ok: false,
          error: COPY_ERRORS[refusal.blocked],
          ...linkedField(refusal),
          ...handMadeField(refusal),
          ...(refusal.receipt === null ? {} : { copyReceipt: refusal.receipt }),
        };
      }

      if (record.kind === "update") {
        await discardDroppedCopies(this.deps.deployedCleanup, {
          target: input.target,
          previous: record.previous,
          desired: record.desired,
          tools: record.tools ?? [],
        });
      }
      const applied = await this.deps.selection.apply({
        target: input.target,
        key,
        kind: record.kind,
        origin: originOf(record.harness),
        release: record.release,
        previous: record.previous,
        desired: record.desired,
        ...(tools === undefined ? {} : { tools }),
        consented: admitted.consented,
      });
      if (applied.ok) {
        const readings = await this.deps.outcomes
          .read({
            target: input.target,
            release: record.release,
            names: record.desired,
            tools: tools ?? [],
          })
          .catch(() => null);
        const report =
          readings === null
            ? undefined
            : reportWrite({
                readings,
                recorded: record.release,
                names: record.desired,
                wrote: new Set(record.desired),
                refused: new Map(),
              });
        return {
          ok: true,
          completed: summarise(record),
          ...(report === undefined ? {} : { report }),
          landed:
            report === undefined
              ? []
              : record.desired.filter((name) =>
                  writtenEverywhere(report, name),
                ),
        };
      }
      if (applied.error === "hand-made-skill-folder") {
        const handMade = await handMadeMet(this.copyGuard, {
          ...scope,
          setAsideFolders,
          names: record.desired,
          ...(tools === undefined ? {} : { tools }),
        });
        return handMade === undefined
          ? { ok: false, error: "retry-failed" }
          : { ok: false, error: applied.error, handMade };
      }
      if (applied.error === "destination-symlinked") {
        const met = await linkedMet(this.copyGuard, {
          ...scope,
          names: record.desired,
          ...(tools === undefined ? {} : { tools }),
        });
        return { ok: false, error: applied.error, ...met };
      }
      return {
        ok: false,
        error: RUN_ERRORS[applied.error],
        ...deploymentReceiptField(applied),
      };
    } catch {
      return { ok: false, error: "retry-failed" };
    }
  }
}

function originOf(harness: string) {
  return { host: "github.com", ownerRepo: harness };
}

function summarise(record: TargetOperation): PendingOperation {
  return {
    kind: record.kind,
    release: record.release,
    desired: record.desired,
  };
}
