import type { ReleaseHeadGitPort } from "../deploy-state/release-head";
import type { ReadLatestRelease } from "../harness/latest-release";
import type { HarnessSkillTree } from "../harness/released-content";
import type { ToolPresencePort } from "../tools/tool-presence-port";
import {
  deploymentReceiptField,
  type SelectionError,
  type SelectionWriter,
} from "./apply-selection";
import type {
  DeployedCleanupPort,
  DeployedContentPort,
  DeployedContentState,
  DeployTarget,
  LinkedDestination,
} from "./deploy-skill";
import { SUPPORTED_TOOLS, type SupportedTool } from "./deploy-tools";
import { discardDroppedCopies } from "./discard-dropped-copies";
import type { GitOrigin } from "./git-origin";
import { GLOBAL_LOCK_KEY, type InFlightLocks } from "./in-flight-locks";
import {
  type CopyBlock,
  copyKeys,
  handMadeField,
  handMadeMet,
  type LocalCopyCheck,
  type LocalCopyGuard,
  linkedField,
  linkedMet,
} from "./local-copy-guard";
import type { PlaceReader } from "./place-reading";
import {
  type SelectionChange,
  SelectionWritePlan,
} from "./selection-write-plan";
import { ConsentSigner } from "./signed-consent";
import { targetInForm } from "./target-in-form";
import { readRecordedRelease, type TargetSelection } from "./target-selection";
import {
  type ReportSkill,
  reportWrite,
  type WriteReport,
  whereRecorded,
} from "./write-report";

export type UpdateSkillRow = { name: string; url: string | null };

export type CopyConsentRow = { name: string; tool: SupportedTool | null };

export type UpdatePreview = {
  release: string;
  chosenRelease: string;
  counts: { changed: number; removed: number; unchanged: number };
  addedByThisDeploy: readonly UpdateSkillRow[];
  changed: readonly UpdateSkillRow[];
  removed: readonly string[];
  unchanged: readonly string[];
  newInRelease: readonly UpdateSkillRow[];
  localEdits: {
    discard: readonly CopyConsentRow[];
    unverified: readonly CopyConsentRow[];
  };
  selection: { current: readonly string[]; desired: readonly string[] };
  copyReceipt: string | null;
  token: string;
};

export type UpdatePreviewError =
  | "repo-not-registered"
  | "no-supported-tool"
  | "not-deployed"
  | "lockfile-malformed"
  | "deployed-unreadable"
  | "inventory-not-configured"
  | "inventory-unreadable"
  | "no-published-tag"
  | "inventory-origin-unavailable"
  | "ref-unresolvable"
  | "skill-not-in-release"
  | "destination-symlinked"
  | "hand-made-skill-folder"
  | "preview-failed";

type PreviewRefusal = {
  ok: false;
  error: UpdatePreviewError;
  linked?: LinkedDestination;
  handMade?: readonly string[];
};

export type UpdatePreviewResult =
  { ok: true; preview: UpdatePreview } | PreviewRefusal;

export type UpdateScope = {
  target: DeployTarget;
  chosenRelease: string;
  current: readonly string[];
  desired: readonly string[];
  tools: readonly SupportedTool[];
  copies: LocalCopyCheck;
};

export type UpdateRunError =
  | UpdatePreviewError
  | "status-out-of-date"
  | "update-in-progress"
  | "operation-unfinished"
  | "deployed-diverged-from-lock"
  | "deployed-unverifiable"
  | "manifest-not-recognised"
  | "manifest-legacy-entry"
  | "deployment-receipt-refused"
  | "update-incomplete"
  | "update-timed-out"
  | "update-failed";

export type UpdateRunResult =
  | { ok: true; release: string; report: WriteReport }
  | {
      ok: false;
      error: UpdateRunError;
      linked?: LinkedDestination;
      handMade?: readonly string[];
      deploymentReceipt?: string;
      report?: WriteReport;
      copyReceipt?: string;
    };

const COPY_ERRORS: Record<CopyBlock, UpdateRunError> = {
  linked: "destination-symlinked",
  "hand-made": "hand-made-skill-folder",
  "local-edits": "deployed-diverged-from-lock",
  unverified: "deployed-unverifiable",
  unreadable: "deployed-unreadable",
  "lockfile-malformed": "lockfile-malformed",
};

const RUN_ERRORS: Record<SelectionError, UpdateRunError> = {
  "manifest-not-recognised": "manifest-not-recognised",
  "manifest-legacy-entry": "manifest-legacy-entry",
  "destination-symlinked": "destination-symlinked",
  "hand-made-skill-folder": "update-failed",
  "deployment-receipt-refused": "deployment-receipt-refused",
  "apply-incomplete": "update-incomplete",
  "apply-timed-out": "update-timed-out",
  "apply-failed": "update-failed",
};

type RepoState = Exclude<
  ReportSkill["state"],
  "already-at-release" | "refused"
>;

const KEPT: Record<DeployedContentState, RepoState> = {
  clean: "written",
  "not-deployed": "missing",
  diverged: "not-updated",
  unverifiable: "not-confirmed",
  "hand-made": "not-updated",
  unreadable: "not-confirmed",
  "lockfile-malformed": "not-confirmed",
};

const DROPPED: Record<DeployedContentState, RepoState> = {
  "not-deployed": "removed",
  clean: "not-removed",
  diverged: "not-removed",
  unverifiable: "not-removed",
  "hand-made": "not-removed",
  unreadable: "not-confirmed",
  "lockfile-malformed": "not-confirmed",
};

export class UpdateTarget {
  private readonly deps: {
    platform: NodeJS.Platform;
    registry: { isRegistered(path: string): Promise<boolean> };
    git: ReleaseHeadGitPort;
    latestRelease: ReadLatestRelease;
    resolveRoot: () => Promise<string | undefined>;
    harnessOrigin: () => Promise<GitOrigin | null>;
    toolPresence: ToolPresencePort;
    copyGuard: Pick<LocalCopyGuard, "check" | "admits">;
    selection: Pick<SelectionWriter, "apply" | "pending" | "readTarget">;
    deployedCleanup: DeployedCleanupPort;
    deployedContent: Pick<DeployedContentPort, "readLockfile" | "classify">;
    outcomes: Pick<PlaceReader, "read">;
    canonicalPath: (path: string) => Promise<string>;
    locks: InFlightLocks;
  };

  private readonly signer = new ConsentSigner();
  private readonly plan: SelectionWritePlan;

  constructor(deps: UpdateTarget["deps"]) {
    this.deps = deps;
    this.plan = new SelectionWritePlan(deps.copyGuard);
  }

  async preview(typed: {
    target: DeployTarget;
    add?: string;
  }): Promise<UpdatePreviewResult> {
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
    try {
      const priced = await this.price(input.target, input.add);
      return priced.ok ? { ok: true, preview: priced.preview } : priced;
    } catch {
      return { ok: false, error: "preview-failed" };
    }
  }

  async run(typed: {
    target: DeployTarget;
    token: string;
    add?: string;
    confirmedCopyReceipt?: string;
  }): Promise<UpdateRunResult> {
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
      key =
        input.target.kind === "repo"
          ? await this.deps.canonicalPath(input.target.repoPath)
          : GLOBAL_LOCK_KEY;
    } catch {
      return { ok: false, error: "update-failed" };
    }
    const run = await this.deps.locks.run(key, () => this.write(input, key));
    return run.ok ? run.value : { ok: false, error: "update-in-progress" };
  }

  private async write(
    input: {
      target: DeployTarget;
      token: string;
      add?: string;
      confirmedCopyReceipt?: string;
    },
    key: string,
  ): Promise<UpdateRunResult> {
    try {
      const priced = await this.price(input.target, input.add);
      if (!priced.ok) {
        return priced;
      }
      const { scope } = priced;
      if (!this.accepts(scope, input.token)) {
        return { ok: false, error: "status-out-of-date" };
      }
      if ((await this.deps.selection.pending(key)) !== null) {
        return { ok: false, error: "operation-unfinished" };
      }
      const origin = await this.deps.harnessOrigin().catch(() => null);
      if (origin === null) {
        return { ok: false, error: "inventory-origin-unavailable" };
      }
      const admitted = this.plan.decide(
        changeOf(scope),
        scope.copies,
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

      await discardDroppedCopies(this.deps.deployedCleanup, {
        target: input.target,
        previous: scope.current,
        desired: scope.desired,
        tools: scope.tools,
      });
      const applied = await this.deps.selection.apply({
        target: input.target,
        key,
        kind: "update",
        origin,
        release: scope.chosenRelease,
        previous: scope.current,
        desired: scope.desired,
        ...(scope.tools.length === 0 ? {} : { tools: scope.tools }),
        consented: admitted.consented,
      });
      if (
        !applied.ok &&
        (applied.error === "manifest-legacy-entry" ||
          applied.error === "manifest-not-recognised")
      ) {
        return { ok: false, error: applied.error };
      }
      const recorded = await readRecordedRelease(
        this.deps.selection,
        input.target,
        origin,
      );
      const report =
        input.target.kind === "global"
          ? reportWrite({
              readings: await this.deps.outcomes.read({
                target: input.target,
                release: scope.chosenRelease,
                names: scope.desired,
                tools: scope.tools,
              }),
              recorded,
              names: scope.desired,
              wrote: new Set(scope.desired),
              refused: new Map(),
            })
          : await this.repoReport(scope, recorded);
      if (applied.ok) {
        return { ok: true, release: scope.chosenRelease, report };
      }
      const written = {
        write: "update",
        target: input.target,
        names: scope.desired,
        ...(scope.tools.length === 0 ? {} : { tools: scope.tools }),
      } as const;
      if (applied.error === "hand-made-skill-folder") {
        const handMade = await handMadeMet(this.deps.copyGuard, written).catch(
          () => undefined,
        );
        return handMade === undefined
          ? { ok: false, error: "update-failed", report }
          : { ok: false, error: applied.error, handMade, report };
      }
      if (applied.error === "destination-symlinked") {
        const met = await linkedMet(this.deps.copyGuard, written);
        return { ok: false, error: applied.error, ...met, report };
      }
      return {
        ok: false,
        error: RUN_ERRORS[applied.error],
        ...deploymentReceiptField(applied),
        report,
      };
    } catch {
      return { ok: false, error: "update-failed" };
    }
  }

  private async repoReport(
    scope: UpdateScope,
    recorded: string | null,
  ): Promise<WriteReport> {
    const kept = new Set(scope.desired);
    const lockfile = await this.deps.deployedContent.readLockfile(scope.target);
    const names = [...new Set([...scope.current, ...scope.desired])];
    const places: WriteReport["places"] = [];
    for (const tool of SUPPORTED_TOOLS) {
      const skills: ReportSkill[] = [];
      for (const name of names) {
        const state = await this.deps.deployedContent
          .classify({
            target: scope.target,
            name,
            tools: [tool],
            release: scope.chosenRelease,
            lockfile,
          })
          .catch(() => "unreadable" as const);
        skills.push(
          reportSkill(
            name,
            kept.has(name)
              ? KEPT[state] === "written"
                ? whereRecorded("written", scope.chosenRelease, recorded)
                : KEPT[state]
              : DROPPED[state],
          ),
        );
      }
      places.push({ tool, path: null, detected: true, skills });
    }
    return { release: scope.chosenRelease, places };
  }

  accepts(scope: UpdateScope, token: string | undefined): boolean {
    return this.signer.matches(this.token(scope), token);
  }

  private async price(
    target: DeployTarget,
    add?: string,
  ): Promise<
    { ok: true; preview: UpdatePreview; scope: UpdateScope } | PreviewRefusal
  > {
    const tools =
      target.kind === "global"
        ? await this.deps.toolPresence.detectGlobalTools()
        : [];
    if (target.kind === "global" && tools.length === 0) {
      return { ok: false, error: "no-supported-tool" };
    }
    const toolScope = tools.length === 0 ? {} : { tools };

    const root = await this.deps.resolveRoot();
    if (root === undefined) {
      return { ok: false, error: "inventory-not-configured" };
    }
    const origin = await this.deps.harnessOrigin().catch(() => null);
    if (origin === null) {
      return { ok: false, error: "inventory-origin-unavailable" };
    }
    const state = readSelection(
      await this.deps.selection.readTarget(target, origin),
    );
    if (!state.ok) {
      return { ok: false, error: state.error };
    }
    const release = await this.deps.latestRelease(root);
    if (!release.known) {
      return { ok: false, error: "inventory-unreadable" };
    }
    const latest = release.tag;
    if (latest === null) {
      return { ok: false, error: "no-published-tag" };
    }
    const [current, next] = await Promise.all([
      this.treesAt(root, state.release),
      this.treesAt(root, latest.name),
    ]);
    if (current === null || next === null) {
      return { ok: false, error: "inventory-unreadable" };
    }

    if (add !== undefined && !next.has(add)) {
      return { ok: false, error: "skill-not-in-release" };
    }
    const added =
      add !== undefined && !state.selection.includes(add) ? [add] : [];
    const desired = [
      ...state.selection.filter((name) => next.has(name)),
      ...added,
    ];

    const change = {
      write: "update",
      target,
      current: state.selection,
      desired,
      release: latest.name,
      ...toolScope,
    } as const;
    const copies = await this.plan.copies(change);
    const planned = this.plan.decide(change, copies, undefined);
    const decision = planned.ok ? planned : planned.refusal;
    if (!decision.ok && decision.blocked === "linked") {
      return {
        ok: false,
        error: "destination-symlinked",
        linked: decision.linked,
      };
    }
    if (!decision.ok && decision.blocked === "hand-made") {
      return {
        ok: false,
        error: "hand-made-skill-folder",
        handMade: decision.handMade,
      };
    }
    if (!decision.ok && decision.receipt === null) {
      return {
        ok: false,
        error:
          decision.blocked === "lockfile-malformed"
            ? "lockfile-malformed"
            : "deployed-unreadable",
      };
    }

    const row = (name: string): UpdateSkillRow => ({
      name,
      url: `https://${origin.host}/${origin.ownerRepo}/tree/${latest.name}/.apm/skills/${name}`,
    });

    const changed = state.selection.filter(
      (name) => next.has(name) && current.get(name) !== next.get(name),
    );
    const removed = state.selection.filter((name) => !next.has(name));
    const unchanged = state.selection.filter(
      (name) => next.has(name) && current.get(name) === next.get(name),
    );
    const newInRelease = [...next.keys()].filter(
      (name) =>
        !current.has(name) &&
        !state.selection.includes(name) &&
        !added.includes(name),
    );
    const scope: UpdateScope = {
      target,
      chosenRelease: latest.name,
      current: state.selection,
      desired,
      tools,
      copies,
    };

    return {
      ok: true,
      scope,
      preview: {
        release: state.release,
        chosenRelease: latest.name,
        counts: {
          changed: changed.length,
          removed: removed.length,
          unchanged: unchanged.length,
        },
        addedByThisDeploy: added.map(row),
        changed: changed.map(row),
        removed,
        unchanged,
        newInRelease: newInRelease.map(row),
        localEdits: {
          discard: consentRows(copies, "local-edits"),
          unverified: consentRows(copies, "unverified"),
        },
        selection: { current: state.selection, desired },
        copyReceipt: decision.ok ? null : decision.receipt,
        token: this.token(scope),
      },
    };
  }

  private token(scope: UpdateScope): string {
    return this.signer.sign({
      kind: "update-preflight",
      target:
        scope.target.kind === "repo"
          ? { kind: "repo", repoPath: scope.target.repoPath }
          : { kind: "global" },
      chosenRelease: scope.chosenRelease,
      current: [...scope.current].sort(),
      desired: [...scope.desired].sort(),
      tools: [...scope.tools].sort(),
      copies: copyKeys(scope.copies),
      content: scope.copies.digest,
    });
  }

  private async treesAt(
    root: string,
    tag: string,
  ): Promise<Map<string, string> | null> {
    const skills: HarnessSkillTree[] | null = await this.deps.git
      .readSkillTreesAtTag(root, tag)
      .catch(() => null);
    return skills === null
      ? null
      : new Map(skills.map((skill) => [skill.name, skill.treeHash]));
  }
}

const changeOf = (scope: UpdateScope): SelectionChange => ({
  write: "update",
  target: scope.target,
  current: scope.current,
  desired: scope.desired,
  release: scope.chosenRelease,
  ...(scope.tools.length === 0 ? {} : { tools: scope.tools }),
});

const reportSkill = (name: string, state: RepoState): ReportSkill =>
  state === "not-updated" ? { name, state, stillAt: null } : { name, state };

function readSelection(
  selection: TargetSelection,
):
  | { ok: true; release: string; selection: readonly string[] }
  | { ok: false; error: UpdatePreviewError } {
  if (selection.kind === "root") {
    return {
      ok: true,
      release: selection.release,
      selection: selection.deployed,
    };
  }
  if (selection.kind === "unreadable") {
    return { ok: false, error: selection.reason };
  }
  return { ok: false, error: "not-deployed" };
}

function consentRows(
  copies: LocalCopyCheck,
  verdict: "local-edits" | "unverified",
): CopyConsentRow[] {
  return copies.findings
    .filter((finding) => finding.verdict === verdict)
    .map((finding) => ({ name: finding.name, tool: finding.tool }));
}
