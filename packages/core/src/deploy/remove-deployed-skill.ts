import type { ToolPresencePort } from "../tools/tool-presence-port";
import {
  deploymentReceiptField,
  type SelectionError,
  type SelectionWriter,
} from "./apply-selection";
import type { ConsentedCopy } from "./copy-set-aside";
import type {
  ApmDriverPort,
  DeployedContentPort,
  DeployTarget,
  LinkedDestination,
} from "./deploy-skill";
import {
  type GlobalLayout,
  SUPPORTED_TOOLS,
  type SupportedTool,
} from "./deploy-tools";
import type { DeployedRefLookup } from "./deployed-ref";
import { formerClaudeRootsHolding } from "./former-claude-folders";
import type { GitOrigin } from "./git-origin";
import { type BlockingCopy, blockingCopies } from "./held-copies";
import { GLOBAL_LOCK_KEY, type InFlightLocks } from "./in-flight-locks";
import {
  type CopyFinding,
  type CopyVerdict,
  consentedCopies,
  copiesOf,
  handMadeIn,
  handMadeMet,
  type LocalCopyCheck,
  LocalCopyGuard,
  linkedIn,
} from "./local-copy-guard";
import { isValidSkillSlug } from "./package-ref";
import {
  globalFolderChecks,
  type RemoveCheck,
  repoCheck,
} from "./remove-check";
import { RemoveConsentIssuer } from "./remove-consent";
import { type EditedFolders, editedFolders } from "./remove-edited-folders";
import { probeReport } from "./remove-probe";
import { SelectionWritePlan } from "./selection-write-plan";
import { targetInForm } from "./target-in-form";
import type { WriteReport } from "./write-report";

export type DeployedRefPort = {
  resolve(input: {
    target: DeployTarget;
    name: string;
  }): Promise<DeployedRefLookup>;
};

type RemoveDeployedSkillInput = {
  type: string;
  name: string;
  target: DeployTarget;
  confirmedRemovalReceipt?: string;
};

export type RemoveDeployedSkillError =
  | "unsupported-primitive-type"
  | "invalid-name"
  | "repo-not-registered"
  | "no-supported-tool"
  | "not-deployed"
  | "lockfile-malformed"
  | "ref-unresolvable"
  | "deployed-unreadable"
  | "deployed-diverged-from-lock"
  | "deployed-diverged-pinned-per-skill"
  | "kept-diverged-from-lock"
  | "cost-not-acknowledged"
  | "remove-in-progress"
  | "manifest-not-recognised"
  | "manifest-legacy-entry"
  | "operation-unfinished"
  | "destination-symlinked"
  | "hand-made-skill-folder"
  | "deployment-receipt-refused"
  | "remove-incomplete"
  | "remove-timed-out"
  | "remove-timed-out-unrecorded"
  | "remove-failed";

const GUARD_REFUSALS: Partial<Record<CopyVerdict, RemoveDeployedSkillError>> = {
  "local-edits": "deployed-diverged-from-lock",
  unreadable: "deployed-unreadable",
  "lockfile-malformed": "lockfile-malformed",
};

const NARROW_ERRORS: Record<SelectionError, RemoveDeployedSkillError> = {
  "manifest-not-recognised": "manifest-not-recognised",
  "manifest-legacy-entry": "manifest-legacy-entry",
  "destination-symlinked": "destination-symlinked",
  "hand-made-skill-folder": "hand-made-skill-folder",
  "deployment-receipt-refused": "deployment-receipt-refused",
  "apply-incomplete": "remove-incomplete",
  "apply-timed-out": "remove-timed-out",
  "apply-failed": "remove-failed",
};

type RemovalFailure = {
  error: RemoveDeployedSkillError;
  deploymentReceipt?: string;
};

type RootSelection = { release: string; previous: readonly string[] };

export type RemovePreflightError =
  | "unsupported-primitive-type"
  | "invalid-name"
  | "repo-not-registered"
  | "no-supported-tool"
  | LocalEditsRefusal
  | "kept-diverged-from-lock"
  | "preflight-failed";

type Priced =
  | {
      ok: true;
      copies: LocalCopyCheck;
      check: RemoveCheck;
      linked?: LinkedDestination;
    }
  | ({
      ok: false;
      error: LocalEditsRefusal | "kept-diverged-from-lock";
      blockingCopies?: BlockingCopy[];
    } & EditedFolders);

type LocalEditsRefusal =
  "deployed-diverged-from-lock" | "deployed-diverged-pinned-per-skill";

type ResolvedScope =
  | { ok: true; scope: "repo" }
  | { ok: true; scope: "global"; detected: readonly SupportedTool[] }
  | { ok: false; error: "no-supported-tool" };

type RemovedScope =
  { kind: "repo" } | { kind: "global"; tools: readonly SupportedTool[] };

export type RemoveDeployedSkillResult =
  | {
      ok: true;
      removed: {
        type: "skill";
        name: string;
        version: string;
        scope: RemovedScope;
      };
      report: WriteReport;
    }
  | ({
      ok: false;
      error: RemoveDeployedSkillError;
      linked?: LinkedDestination;
      handMade?: readonly string[];
      deploymentReceipt?: string;
      report?: WriteReport;
      check?: RemoveCheck;
      receipt?: string;
      blockingCopies?: BlockingCopy[];
    } & EditedFolders);

export type RemovePreflightResult =
  | {
      ok: true;
      check: RemoveCheck;
      receipt: string;
    }
  | ({
      ok: false;
      error: RemovePreflightError;
      blockingCopies?: BlockingCopy[];
    } & EditedFolders);

export type BulkRemoveTarget = {
  target: DeployTarget;
  confirmedRemovalReceipt?: string;
  refused?: RemovePreflightError;
};

type BulkRemovedRow = { target: DeployTarget; version: string };
type BulkRemoveRefusedRow = {
  target: DeployTarget;
  reason: RemovePreflightError;
};
type BulkRemoveFailedRow = {
  target: DeployTarget;
  reason: RemoveDeployedSkillError;
  deploymentReceipt?: string;
  report?: WriteReport;
};

export type BulkRemoveReport = {
  name: string;
  removed: BulkRemovedRow[];
  refused: BulkRemoveRefusedRow[];
  failed: BulkRemoveFailedRow[];
};

export class RemoveDeployedSkill {
  private readonly deps: {
    platform: NodeJS.Platform;
    registry: { isRegistered(path: string): Promise<boolean> };
    deployedRef: DeployedRefPort;
    copyGuard?: Pick<LocalCopyGuard, "check" | "admits">;
    deployedContent: Pick<
      DeployedContentPort,
      | "readLockfile"
      | "classify"
      | "contentDigest"
      | "linkedDestination"
      | "handMadeFolders"
    >;
    apm: Pick<ApmDriverPort, "removeSkill">;
    toolPresence: ToolPresencePort;
    globalLayout: () => GlobalLayout;
    canonicalPath: (path: string) => Promise<string>;
    locks: InFlightLocks;
    selection?: SelectionWriter;
    harnessOrigin?: () => Promise<GitOrigin | null>;
  };

  private readonly consent = new RemoveConsentIssuer();
  private readonly copyGuard: Pick<LocalCopyGuard, "check" | "admits">;
  private readonly plan: SelectionWritePlan;

  constructor(deps: RemoveDeployedSkill["deps"]) {
    this.deps = deps;
    this.copyGuard =
      deps.copyGuard ?? new LocalCopyGuard({ content: deps.deployedContent });
    this.plan = new SelectionWritePlan(this.copyGuard);
  }

  async preflight(
    typed: RemoveDeployedSkillInput,
  ): Promise<RemovePreflightResult> {
    const input = this.inForm(typed);
    const rejection = await this.rejectBadRequest(input);
    if (rejection !== undefined) {
      return { ok: false, error: rejection };
    }

    let scope: ResolvedScope;
    try {
      scope = await this.resolveScope(input.target);
    } catch {
      return { ok: false, error: "preflight-failed" };
    }
    if (!scope.ok) {
      return { ok: false, error: scope.error };
    }

    try {
      const lookup = await this.deps.deployedRef
        .resolve({ target: input.target, name: input.name })
        .catch(() => null);
      const priced = await this.price(
        input,
        scope,
        lookup?.ok === true ? lookup.version : undefined,
        await this.rootSelection(input.target),
      );
      if (!priced.ok) {
        return priced;
      }
      return {
        ok: true,
        check: priced.check,
        receipt: this.consent.receipt(
          input,
          priced.check,
          priced.copies.digest,
        ),
      };
    } catch {
      return { ok: false, error: "preflight-failed" };
    }
  }

  private async price(
    input: RemoveDeployedSkillInput,
    scope: ResolvedScope & { ok: true },
    release: string | undefined,
    root: RootSelection | null,
  ): Promise<Priced> {
    const kept =
      root === null ? [] : root.previous.filter((name) => name !== input.name);
    const all =
      root === null || kept.length === 0
        ? await this.runCheck(input, scope, release)
        : await this.plan.copies({
            write: "remove",
            target: input.target,
            current: root.previous,
            desired: kept,
            release: root.release,
            ...(scope.scope === "global" ? { tools: scope.detected } : {}),
          });
    const copies = copiesOf(all, [input.name]);
    const keptFindings = all.findings.filter(
      (finding) => finding.name !== input.name,
    );
    const linked = linkedIn(
      this.copyGuard.admits({ write: "remove", target: input.target }, all),
    );
    if (
      linked === undefined &&
      copies.findings.some((finding) => finding.verdict === "local-edits")
    ) {
      return {
        ok: false,
        error: await this.localEditsRefusal(input.target),
        ...editedFolders(
          copies.findings,
          scope.scope === "global" ? scope.detected : SUPPORTED_TOOLS,
          this.deps.globalLayout(),
        ),
      };
    }
    const editedKept = this.keptWith(keptFindings, "local-edits");
    if (editedKept.length > 0) {
      return {
        ok: false,
        error: "kept-diverged-from-lock",
        blockingCopies: editedKept,
      };
    }
    const keptUnverified = this.keptWith(keptFindings, "unverified").map(
      ({ name, folders }) => ({ name, folders }),
    );
    const check: RemoveCheck = {
      ...(scope.scope === "repo"
        ? repoCheck(copies)
        : {
            scope: "global",
            tools: await globalFolderChecks(
              this.deps,
              input,
              scope.detected,
              copies,
            ),
          }),
      ...(keptUnverified.length === 0 ? {} : { keptUnverified }),
    };
    return { ok: true, copies: all, check, ...(linked ? { linked } : {}) };
  }

  private async rootSelection(
    target: DeployTarget,
  ): Promise<RootSelection | null> {
    const origin = (await this.deps.harnessOrigin?.()) ?? null;
    const current =
      origin === null
        ? undefined
        : await this.deps.selection?.readTarget(target, origin);
    return current?.kind === "root"
      ? { release: current.release, previous: current.deployed }
      : null;
  }

  private keptWith(
    findings: readonly CopyFinding[],
    verdict: "local-edits" | "unverified",
  ): BlockingCopy[] {
    return blockingCopies(
      findings.filter((finding) => finding.verdict === verdict),
      this.deps.globalLayout(),
    );
  }

  private async localEditsRefusal(
    target: DeployTarget,
  ): Promise<LocalEditsRefusal> {
    const origin = (await this.deps.harnessOrigin?.()) ?? null;
    const current =
      origin === null
        ? undefined
        : await this.deps.selection?.readTarget(target, origin);
    return current?.kind === "pinned-per-skill"
      ? "deployed-diverged-pinned-per-skill"
      : "deployed-diverged-from-lock";
  }

  private async runCheck(
    input: RemoveDeployedSkillInput,
    scope: ResolvedScope & { ok: true },
    release: string | undefined,
  ): Promise<LocalCopyCheck> {
    const tools =
      scope.scope === "repo"
        ? undefined
        : [
            ...scope.detected,
            ...SUPPORTED_TOOLS.filter((tool) => !scope.detected.includes(tool)),
          ];
    const formerClaudeRoots =
      scope.scope === "global" ? await this.formerClaudeRoots(input) : [];
    return await this.copyGuard.check({
      write: "remove",
      target: input.target,
      names: [input.name],
      ...(tools === undefined ? {} : { tools }),
      ...(formerClaudeRoots.length === 0 ? {} : { formerClaudeRoots }),
      ...(release === undefined ? {} : { release }),
    });
  }

  private async formerClaudeRoots(
    input: RemoveDeployedSkillInput,
  ): Promise<string[]> {
    const lockfile = await this.deps.deployedContent.readLockfile(input.target);
    return lockfile !== "missing" && lockfile.ok
      ? formerClaudeRootsHolding(
          lockfile.deployments,
          this.deps.globalLayout(),
          input.name,
        )
      : [];
  }

  async execute(
    typed: RemoveDeployedSkillInput,
  ): Promise<RemoveDeployedSkillResult> {
    return this.executeInForm(this.inForm(typed));
  }

  private async executeInForm(
    input: RemoveDeployedSkillInput,
  ): Promise<RemoveDeployedSkillResult> {
    const rejection = await this.rejectBadRequest(input);
    if (rejection !== undefined) {
      return { ok: false, error: rejection };
    }

    let scope: ResolvedScope;
    let lockKey: string;
    try {
      scope = await this.resolveScope(input.target);
      lockKey =
        input.target.kind === "repo"
          ? await this.deps.canonicalPath(input.target.repoPath)
          : GLOBAL_LOCK_KEY;
    } catch {
      return { ok: false, error: "remove-failed" };
    }
    if (!scope.ok) {
      return { ok: false, error: scope.error };
    }

    const run = await this.deps.locks.run(lockKey, () =>
      this.remove(input, scope, lockKey),
    );
    return run.ok ? run.value : { ok: false, error: "remove-in-progress" };
  }

  async executeBatch(input: {
    name: string;
    targets: readonly BulkRemoveTarget[];
  }): Promise<BulkRemoveReport> {
    const report: BulkRemoveReport = {
      name: input.name,
      removed: [],
      refused: [],
      failed: [],
    };

    for (const entry of input.targets) {
      const target = targetInForm(entry.target, this.deps.platform);
      if (entry.refused !== undefined) {
        report.refused.push({ target, reason: entry.refused });
        continue;
      }

      const result = await this.executeInForm({
        type: "skill",
        name: input.name,
        target,
        confirmedRemovalReceipt: entry.confirmedRemovalReceipt,
      }).catch(
        (): RemoveDeployedSkillResult => ({
          ok: false,
          error: "remove-failed",
        }),
      );

      if (result.ok) {
        report.removed.push({
          target,
          version: result.removed.version,
        });
      } else {
        report.failed.push({
          target,
          reason: result.error,
          ...deploymentReceiptField(result),
          ...(result.report ? { report: result.report } : {}),
        });
      }
    }

    return report;
  }

  private inForm(input: RemoveDeployedSkillInput): RemoveDeployedSkillInput {
    return { ...input, target: targetInForm(input.target, this.deps.platform) };
  }

  private async resolveScope(target: DeployTarget): Promise<ResolvedScope> {
    if (target.kind === "repo") {
      return { ok: true, scope: "repo" };
    }
    const detected = await this.deps.toolPresence.detectGlobalTools();
    return detected.length === 0
      ? { ok: false, error: "no-supported-tool" }
      : { ok: true, scope: "global", detected };
  }

  private async rejectBadRequest(
    input: RemoveDeployedSkillInput,
  ): Promise<
    | "unsupported-primitive-type"
    | "invalid-name"
    | "repo-not-registered"
    | undefined
  > {
    if (input.type !== "skill") {
      return "unsupported-primitive-type";
    }
    if (!isValidSkillSlug(input.name)) {
      return "invalid-name";
    }
    if (
      input.target.kind === "repo" &&
      !(await this.deps.registry.isRegistered(input.target.repoPath))
    ) {
      return "repo-not-registered";
    }
    return undefined;
  }

  private async planRemoval(
    target: DeployTarget,
    name: string,
    lockKey: string,
  ): Promise<
    | {
        kind: "root";
        selection: SelectionWriter;
        origin: GitOrigin;
        release: string;
        previous: string[];
      }
    | { kind: "per-skill"; ref: string; version: string }
    | { kind: "refused"; error: RemoveDeployedSkillError }
  > {
    const origin = (await this.deps.harnessOrigin?.()) ?? null;
    const selection = this.deps.selection;
    if (origin !== null && selection !== undefined) {
      const current = await selection.readTarget(target, origin);
      if (current.kind === "unreadable") {
        return { kind: "refused", error: current.reason };
      }
      if (current.kind === "root") {
        if (!current.deployed.includes(name)) {
          return { kind: "refused", error: "not-deployed" };
        }
        if ((await selection.pending(lockKey)) !== null) {
          return { kind: "refused", error: "operation-unfinished" };
        }
        return {
          kind: "root",
          selection,
          origin,
          release: current.release,
          previous: current.deployed,
        };
      }
    }
    const lookup = await this.deps.deployedRef.resolve({ target, name });
    return lookup.ok
      ? { kind: "per-skill", ref: lookup.ref, version: lookup.version }
      : { kind: "refused", error: lookup.reason };
  }

  private async remove(
    input: RemoveDeployedSkillInput,
    scope: ResolvedScope & { ok: true },
    lockKey: string,
  ): Promise<RemoveDeployedSkillResult> {
    const target = input.target;
    const detected = scope.scope === "global" ? scope.detected : undefined;
    try {
      const plan = await this.planRemoval(target, input.name, lockKey);
      if (plan.kind === "refused") {
        return { ok: false, error: plan.error };
      }
      const version = plan.kind === "root" ? plan.release : plan.version;
      const rest =
        plan.kind === "root"
          ? plan.previous.filter((each) => each !== input.name)
          : [];

      const priced = await this.price(
        input,
        scope,
        version,
        plan.kind === "root" ? plan : null,
      );
      if (!priced.ok) {
        return priced;
      }
      if (priced.linked !== undefined) {
        return {
          ok: false,
          error: "destination-symlinked",
          linked: priced.linked,
        };
      }
      const metBefore = handMadeIn(
        this.copyGuard.admits(
          { write: "remove", target },
          copiesOf(priced.copies, rest),
        ),
      );
      if (metBefore !== undefined) {
        return {
          ok: false,
          error: "hand-made-skill-folder",
          handMade: metBefore,
        };
      }
      const refusal = priced.copies.findings
        .map((finding) => GUARD_REFUSALS[finding.verdict])
        .find((error) => error !== undefined);
      if (refusal !== undefined) {
        return { ok: false, error: refusal };
      }
      const consentScope = { target, name: input.name };
      if (
        !this.consent.accepts(
          consentScope,
          priced.check,
          priced.copies.digest,
          input.confirmedRemovalReceipt,
        )
      ) {
        return {
          ok: false,
          error: "cost-not-acknowledged",
          check: priced.check,
          receipt: this.consent.receipt(
            consentScope,
            priced.check,
            priced.copies.digest,
          ),
        };
      }

      const failed =
        plan.kind === "root"
          ? await this.narrowSelection(
              plan,
              input,
              lockKey,
              detected,
              consentedCopies(priced.copies.findings),
            )
          : await this.uninstallPackage(target, plan.ref);
      const failure = failed?.error ?? null;
      if (failure === "destination-symlinked") {
        const linked = await this.deps.deployedContent.linkedDestination({
          target,
          name: input.name,
          ...(detected === undefined ? {} : { tools: detected }),
        });
        if (linked !== null) {
          return { ok: false, error: failure, linked };
        }
      }
      if (failure === "hand-made-skill-folder") {
        const met = await handMadeMet(this.copyGuard, {
          write: "remove",
          target,
          names: rest,
          ...(detected === undefined ? {} : { tools: detected }),
        });
        if (met !== undefined) {
          return { ok: false, error: failure, handMade: met };
        }
      }
      if (failure !== null) {
        return {
          ok: false,
          error:
            failure === "destination-symlinked" ||
            failure === "hand-made-skill-folder"
              ? "remove-failed"
              : failure,
          ...deploymentReceiptField(failed ?? {}),
          report: await probeReport(
            this.deps,
            target,
            input.name,
            version,
            priced.check.scope === "global"
              ? priced.check.tools.map((folder) => folder.tool)
              : undefined,
          ),
        };
      }

      return {
        ok: true,
        removed: {
          type: "skill",
          name: input.name,
          version,
          scope:
            detected === undefined
              ? { kind: "repo" }
              : { kind: "global", tools: detected },
        },
        report: await probeReport(
          this.deps,
          target,
          input.name,
          version,
          detected,
        ),
      };
    } catch {
      return { ok: false, error: "remove-failed" };
    }
  }

  private async narrowSelection(
    plan: {
      selection: SelectionWriter;
      origin: GitOrigin;
      release: string;
      previous: string[];
    },
    input: RemoveDeployedSkillInput,
    lockKey: string,
    detected: readonly SupportedTool[] | undefined,
    consented: readonly ConsentedCopy[],
  ): Promise<RemovalFailure | null> {
    const applied = await plan.selection.apply({
      target: input.target,
      key: lockKey,
      kind: "remove",
      origin: plan.origin,
      release: plan.release,
      previous: plan.previous,
      desired: plan.previous.filter((name) => name !== input.name),
      ...(detected === undefined ? {} : { tools: detected }),
      consented,
    });
    if (applied.ok) {
      return null;
    }
    return {
      error: NARROW_ERRORS[applied.error],
      ...deploymentReceiptField(applied),
    };
  }

  private async uninstallPackage(
    target: DeployTarget,
    ref: string,
  ): Promise<RemovalFailure | null> {
    const removed = await this.deps.apm.removeSkill({ target, ref });
    if (removed.ok) {
      return null;
    }
    return {
      error:
        removed.reason === "timed-out"
          ? "remove-timed-out-unrecorded"
          : removed.reason === "destination-symlinked"
            ? "destination-symlinked"
            : "remove-failed",
    };
  }
}
