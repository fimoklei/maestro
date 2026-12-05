import type {
  BulkDeployReport,
  GlobalFolderState,
  WriteReport,
} from "@maestro/core";
import { useState } from "react";
import { GLOBAL, NO_TOOL_DETECTED } from "../deploy-state/deploy-state-copy";
import type { DeployStateRead } from "../deploy-state/deployed-view";
import type { DeployStateNotice } from "../deploy-state/notice-copy";
import {
  deployAttentionNotice,
  deployNotice,
  deployNoticeFor,
  deployRecoveryFor,
} from "../deploy-state/notice-copy";
import { RETRY_DEPLOY } from "../deploy-state/release-head-copy";
import { UpdateTargetAction } from "../deploy-state/update-target-action";
import { useDeployState } from "../deploy-state/use-deploy-state";
import {
  type GlobalDeployStateView,
  useGlobalDeployState,
} from "../deploy-state/use-global-deploy-state";
import {
  type RetryOperation,
  useRetryOperation,
} from "../deploy-state/use-retry-operation";
import { writesToGroup } from "../deploy-state/writes-to-group";
import { type DriftViewModel, driftViewModel } from "../drift/drift-view-model";
import { useDrift, useGlobalDrift } from "../drift/use-drift";
import type { DeploymentTarget } from "../inventory/deployed-rollup";
import {
  type DeployTarget,
  useDeploySkill,
} from "../inventory/use-deploy-skill";
import type { RegisteredRepo } from "../registry/use-registry";
import { repoTargetName } from "../shell/target-name";
import { ACTIONS } from "../ui/busy-copy";
import { Button } from "../ui/button";
import { DEPLOY_AGAIN, deployAgainLabel } from "../ui/control-labels";
import type { FoldLine } from "../ui/fold-list";
import type { NoticeContent } from "../ui/notice";
import type { ReportGroup, ReportRowAction } from "../ui/report";
import { useScreenWrites, useWriteAction } from "../ui/use-write-action";
import { BulkDeployDialog } from "./bulk-deploy-dialog";
import {
  type BulkDeployRunState,
  ranWith,
  redeployedIn,
  type SkillRelease,
} from "./bulk-deploy-run-state";
import { bulkDeploySkillGroups } from "./bulk-deploy-skill-groups";
import { globalToolTargets, repoTarget } from "./deployment-target-rows";
import { type HeldDeployView, heldDeployView } from "./held-deploy-view";
import { planBulkDeploy } from "./plan-bulk-deploy";
import {
  bulkDeployDescription,
  bulkDeployDidNotRun,
  DEPLOY_SKILLS,
  globalOptionLabel,
  NO_TARGET_CHOSEN,
  TARGETS_LOADING,
} from "./skills-copy";
import { useBulkDeploy, useDeployAgain } from "./use-bulk-deploy";
import { landedByRetry, writtenToLines } from "./written-to-view";

type BulkDeployProps = {
  stagedNames: string[];
  repos: RegisteredRepo[];
  registryReady: boolean;
};

// The selection bar's **Deploy skills** and the dialog it opens (#291, #292).
export function BulkDeployAction({
  onSelectionSpent,
  ...props
}: BulkDeployProps & { onSelectionSpent: () => void }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button variant="primary" size="sm" onClick={() => setOpen(true)}>
        {DEPLOY_SKILLS}
      </Button>
      {/* Mounted only while open, so the target reads start with the dialog
          and a closed one leaves no stale Report behind. */}
      {open ? (
        <BulkDeployRun
          {...props}
          onClose={(reported) => {
            setOpen(false);
            if (reported) onSelectionSpent();
          }}
        />
      ) : null}
    </>
  );
}

// A repo's value is its absolute path, so it can never collide with this literal.
const GLOBAL_VALUE = "global";

// Skips what is already up to date on the chosen target.
export function BulkDeployRun({
  stagedNames,
  repos,
  registryReady,
  onClose,
}: BulkDeployProps & { onClose: (reported: boolean) => void }) {
  const [chosen, setChosen] = useState<string | null>(null);
  const [run, setRun] = useState<BulkDeployRunState>({ phase: "choosing" });
  const bulk = useBulkDeploy();
  // Reuses the single-deploy path with the row's own receipt (#66).
  const forceDeploy = useDeploySkill();
  const screen = useScreenWrites();
  // A held run's footer Deploy again; its report replaces the held rows.
  const again = useDeployAgain();
  const ran =
    bulk.data === undefined || again.data === undefined
      ? bulk.data
      : { ...again.data, failed: [...bulk.data.failed, ...again.data.failed] };
  // Retry deploy in the Report's footer; its outcome replaces the run's.
  const retry = useRetryOperation(screen, () =>
    ran?.report?.release == null
      ? null
      : {
          operation: { kind: "deploy", release: ran.report.release },
          subject: null,
        },
  );
  // A new run or a new target leaves every earlier write's outcome behind.
  const startOver = (next: BulkDeployRunState) => {
    bulk.reset();
    again.reset();
    retry.reset();
    setRun(next);
  };
  // The Report states the run, its request failure included.
  const bulkWrite = useWriteAction(bulk, {
    screen,
    action: "deploy",
    subject: () => null,
    failure: () => null,
  });
  // The Report states the reinstall: its row moves to Deployed.
  const forceWrite = useWriteAction(forceDeploy, {
    screen,
    action: "deploy",
    subject: () => null,
    failure: (error) => ({ ...deployNotice(error), level: "error" as const }),
  });
  // The Report states the run again: held rows move to Deployed.
  const againWrite = useWriteAction(again, {
    screen,
    action: "deploy",
    subject: () => null,
    failure: (error) => ({ ...deployNotice(error), level: "error" as const }),
  });

  const isKnown =
    chosen === GLOBAL_VALUE || repos.some((repo) => repo.path === chosen);
  const selected = isKnown ? chosen : null;
  const isGlobal = selected === GLOBAL_VALUE;
  // Shortened like every other target name in the cockpit (#211).
  const repoPaths = repos.map((repo) => repo.path);
  const repoSelected = selected !== null && !isGlobal;
  const chosenRun: { target: DeployTarget; label: string } | null =
    selected === null
      ? null
      : isGlobal
        ? { target: { kind: "global" }, label: GLOBAL }
        : {
            target: { kind: "repo", repoPath: selected },
            label: repoTargetName(selected, repoPaths),
          };

  const repoDeployState = useDeployState(
    repoSelected ? selected : "",
    registryReady && repoSelected,
  );
  const globalDeployState = useGlobalDeployState(registryReady);
  const repoDrift = useDrift(
    repoSelected ? selected : "",
    registryReady && repoSelected,
  );
  const globalDrift = useGlobalDrift(registryReady && isGlobal);
  const deployState = isGlobal ? globalDeployState : repoDeployState;
  const rawDrift = isGlobal ? globalDrift : repoDrift;
  const drift = driftViewModel(rawDrift);
  // The plan waits rather than guessing, or every skill reads "not deployed" and
  // gets a pointless reinstall.
  const targetLoading =
    chosenRun !== null &&
    registryReady &&
    (deployState.data === undefined || rawDrift.data === undefined);

  const globalTools = globalDeployState.data?.detectedTools;
  const globalDisabled = globalTools !== undefined && globalTools.length === 0;

  // The one plan the dialog shows and the run follows, so they cannot disagree.
  const preview =
    chosenRun === null || targetLoading
      ? null
      : planBulkDeploy(
          stagedNames,
          chosenBulkDeployTargets({
            isGlobal,
            targetLabel: chosenRun.label,
            target: chosenRun.target,
            globalState: globalDeployState.data,
            repoRead: repoDeployState,
            drift,
          }),
        );

  const onDeploy = () => {
    if (chosenRun === null || preview === null) return;
    startOver(ranWith(preview));
    if (preview.toDeploy.length > 0) {
      bulkWrite.run({ names: preview.toDeploy, target: chosenRun.target });
    }
  };

  // Empty until bulk.data lands, so the skipped-clean plan still shows. A
  // failed request never falls back to this shape — it takes the error branch.
  const view =
    run.phase !== "ran" || chosenRun === null || bulk.isPending
      ? null
      : bulkDeployReportView({
          report: ran ?? {
            target: chosenRun.target,
            deployed: [],
            attention: [],
            failed: [],
          },
          globalFolders: isGlobal
            ? (globalDeployState.data?.folders ?? [])
            : [],
          skippedClean: run.plan.skippedClean,
          redeployed: run.redeployed,
          retried: retry.landed(chosenRun.target)?.report ?? null,
          landedByRetry: retryLanded(retry.landed(chosenRun.target)),
          reread: run.reread,
          targetLabel: chosenRun.label,
          requestFailed: bulk.isError,
        });

  const close = () => onClose(run.phase !== "choosing" && !bulk.isError);

  // The Report described a target Update target may move, so it takes the
  // dialog's place.
  if (run.phase === "updating" && chosenRun !== null) {
    return (
      <UpdateTargetAction
        targetName={chosenRun.label}
        target={chosenRun.target}
        add={run.add}
        onClose={close}
      />
    );
  }

  return (
    <BulkDeployDialog
      count={stagedNames.length}
      targets={[
        {
          value: GLOBAL_VALUE,
          label: globalOptionLabel(globalTools),
          disabled: globalDisabled,
        },
        ...repos.map((repo) => ({
          value: repo.path,
          label: repoTargetName(repo.path, repoPaths),
        })),
      ]}
      selected={selected}
      skills={bulkDeploySkillGroups(stagedNames, preview)}
      description={
        preview === null || chosenRun === null
          ? null
          : bulkDeployDescription(preview.toDeploy.length, chosenRun.label)
      }
      writesTo={
        isGlobal && globalDeployState.data
          ? writesToGroup(globalDeployState.data.folders)
          : null
      }
      onSelect={(value) => {
        startOver({ phase: "choosing" });
        setChosen(value);
      }}
      unavailable={
        !registryReady || targetLoading
          ? TARGETS_LOADING
          : selected === null
            ? NO_TARGET_CHOSEN
            : isGlobal && globalDisabled
              ? NO_TOOL_DETECTED
              : null
      }
      fieldsChanged={chosen !== null}
      busy={
        bulkWrite.phase === "running" ||
        forceWrite.phase === "running" ||
        againWrite.phase === "running" ||
        (chosenRun !== null && retry.isRetrying(chosenRun.target))
      }
      failure={
        view?.tone === "error"
          ? {
              level: "error",
              label: bulkDeployDidNotRun(view.targetLabel),
              message: view.message,
            }
          : null
      }
      report={
        view === null || chosenRun === null || view.tone === "error"
          ? null
          : {
              heading: bulkDeploySummary({
                targetLabel: view.targetLabel,
                counts: view.counts,
              }),
              writtenTo: view.writtenTo,
              notice: view.hold?.notice ?? null,
              action:
                view.hold !== null
                  ? {
                      label: DEPLOY_AGAIN,
                      onRun: () =>
                        againWrite.run({
                          target: chosenRun.target,
                          held: view.hold?.held ?? [],
                        }),
                    }
                  : view.retry
                    ? {
                        label: RETRY_DEPLOY,
                        onRun: () => retry.run(chosenRun.target),
                      }
                    : null,
              groups: bulkDeployReportGroups({
                view,
                force: {
                  run: (name, confirmedCopyReceipt) =>
                    forceWrite.run(
                      {
                        type: "skill",
                        name,
                        target: chosenRun.target,
                        confirmedCopyReceipt,
                      },
                      {
                        onSuccess: ({ deployed, report }) =>
                          setRun((current) =>
                            redeployedIn(
                              current,
                              {
                                name: deployed.name,
                                version: deployed.version,
                              },
                              report,
                            ),
                          ),
                      },
                    ),
                  running: forceDeploy.isPending
                    ? forceDeploy.variables.name
                    : null,
                },
                onUpdate: (add) => setRun({ phase: "updating", add }),
              }),
            }
      }
      reportFailure={
        forceWrite.failure ??
        againWrite.failure ??
        (chosenRun === null
          ? null
          : retryFailure(retry.failure(chosenRun.target)))
      }
      onDeploy={onDeploy}
      onClose={close}
    />
  );
}

type BulkReportCounts = {
  deployed: number;
  skipped: number;
  attention: number;
  failed: number;
};

// "error" is the bulk request itself failing: zeroed counts never read as clean.
type BulkDeployReportView =
  | {
      tone: "ran";
      targetLabel: string;
      // Every success, at the release the target already follows (#956).
      deployed: SkillRelease[];
      skipped: string[];
      attention: BulkDeployReport["attention"];
      failed: BulkDeployReport["failed"];
      /** Global only: one line per Global folder. */
      writtenTo: FoldLine[] | null;
      /** The install stopped short: Retry deploy finishes it. */
      retry: boolean;
      /** Local edits held the whole Global run: Deploy again resolves it. */
      hold: HeldDeployView | null;
      counts: BulkReportCounts;
    }
  | {
      tone: "error";
      targetLabel: string;
      message: string;
    };

// One idea: how many reached the target, a skill already up to date
// included. The groups carry the other counts.
function bulkDeploySummary(input: {
  targetLabel: string;
  counts: BulkReportCounts;
}): string {
  const { deployed, skipped, attention, failed } = input.counts;
  const total = deployed + skipped + attention + failed;
  return `Deployed ${deployed + skipped} of ${total} ${total === 1 ? "skill" : "skills"} to ${input.targetLabel}`;
}

function bulkDeployReportView(input: {
  report: BulkDeployReport;
  // Global's folders as the dialog read them; empty for a repository.
  globalFolders: readonly GlobalFolderState[];
  skippedClean: string[];
  // Attention rows a later Deploy again succeeded on.
  redeployed: SkillRelease[];
  // A completed Retry deploy's read of the Global folders; null before one.
  retried: WriteReport | null;
  landedByRetry: { release: string; landed: readonly string[] } | null;
  // A row's Deploy again's read of the Global folders; null before one.
  reread: WriteReport | null;
  targetLabel: string;
  // `report` carries no real data when true — must never be read.
  requestFailed?: boolean;
}): BulkDeployReportView {
  const { report, skippedClean, redeployed, targetLabel } = input;

  if (input.requestFailed) {
    // Never the error's own text: the bulk route answers 200 with a report, so a
    // thrown error is a dropped connection or a malformed request.
    return {
      tone: "error",
      targetLabel,
      message:
        "The Maestro server didn't respond. Deploy to this target again.",
    };
  }

  // A merged failure line carries every affected skill — sum names, not lines.
  const failedCount = report.failed.reduce(
    (total, line) => total + line.names.length,
    0,
  );

  const attention = report.attention.filter(
    (row) => !redeployed.some((done) => done.name === row.name),
  );
  // On Global the folders state an unfinished install; its retry reads them
  // again.
  const global = report.target.kind === "global";
  const places = global
    ? (input.retried ?? input.reread ?? report.report ?? null)
    : null;
  const retry =
    places !== null && input.retried === null && report.unfinished === true;
  // Its rows are stated once, in the block above the folders.
  const hold = heldDeployView(report, input.globalFolders, skippedClean);
  const skipped = skippedClean.filter((name) => !hold?.names.includes(name));
  const lines =
    hold?.lines ??
    (places === null
      ? null
      : writtenToLines({ ran: report, report: places, skipped, retry }));
  const landed = landedByRetry(report, input.landedByRetry);
  const deployed = [...report.deployed, ...landed, ...redeployed];

  return {
    tone: "ran",
    targetLabel,
    deployed,
    skipped,
    attention: hold === null ? attention : [],
    failed:
      places === null
        ? report.failed
        : report.failed.filter((line) => line.error !== "deploy-incomplete"),
    writtenTo: lines,
    retry,
    hold,
    counts: {
      deployed: deployed.length,
      skipped: skipped.length,
      attention: hold?.names.length ?? attention.length,
      failed: failedCount - landed.length,
    },
  };
}

const retryLanded = (
  answer: ReturnType<RetryOperation["landed"]>,
): { release: string; landed: readonly string[] } | null =>
  answer === null
    ? null
    : { release: answer.completed.release, landed: answer.landed };

const retryFailure = (
  notice: DeployStateNotice | null,
): NoticeContent | null =>
  notice === null ? null : { ...notice, level: "error" };

type Force = {
  /** The row's own consent, so an inline deploy grants only what it read. */
  run: (name: string, confirmedCopyReceipt?: string) => void;
  /** The skill whose Deploy again is in flight: a second press would send a second deploy (#757). */
  running: string | null;
};

function deployAgain(
  name: string,
  copyReceipt: string | undefined,
  force: Force,
): ReportRowAction {
  const onClick = () => force.run(name, copyReceipt);
  if (force.running === null) return { label: deployAgainLabel(name), onClick };
  return force.running === name
    ? {
        label: ACTIONS.deploy.busy,
        onClick,
        status: "busy",
      }
    : { label: deployAgainLabel(name), onClick, status: "locked" };
}

function recoveryAction(
  row: BulkDeployReport["attention"][number],
  onUpdate: ((name: string) => void) | undefined,
): ReportRowAction | undefined {
  const recovery = deployRecoveryFor(row.error);
  return recovery !== null && onUpdate
    ? { label: recovery.label, onClick: () => onUpdate(row.name) }
    : undefined;
}

/** The run folded into the Report's groups. Empty groups are not drawn. */
function bulkDeployReportGroups(input: {
  view: Extract<BulkDeployReportView, { tone: "ran" }>;
  force: Force;
  /** Update target priced with this skill: the release move the deploy lacked (#955). */
  onUpdate?: (name: string) => void;
}): ReportGroup[] {
  const { view, force, onUpdate } = input;
  return [
    {
      tone: "failed",
      label: "Failed",
      rows: view.failed.map((line) => ({
        name: line.names.join(", "),
        count: line.names.length,
        notice: deployNoticeFor(line.error, line.linked, line.handMade),
      })),
    },
    {
      tone: "attention",
      label: "Attention",
      rows: view.attention.map((row) => ({
        name: row.name,
        notice: deployAttentionNotice(row),
        action: row.forceable
          ? deployAgain(row.name, row.copyReceipt, force)
          : recoveryAction(row, onUpdate),
      })),
    },
    {
      tone: "neutral",
      label: "Already up to date",
      rows: view.skipped.map((name) => ({ name })),
    },
    {
      tone: "good",
      label: "Deployed",
      rows: view.deployed.map((row) => ({
        name: row.name,
        detail: row.version,
      })),
    },
  ];
}

// Global is one target per detected tool — apm tracks each tool's install
// separately, so present-on-Claude-missing-on-Codex must not read as clean
// (#292). Still-loading stays "pending", so a skill is attempted, not assumed clean.
function chosenBulkDeployTargets(params: {
  isGlobal: boolean;
  targetLabel: string;
  // What a write would name. Every row here belongs to the one chosen target.
  target: DeployTarget;
  globalState:
    | Pick<GlobalDeployStateView, "folders" | "releaseHead" | "skipped">
    | undefined;
  // Ignored when isGlobal is true.
  repoRead: DeployStateRead;
  drift: DriftViewModel;
}): DeploymentTarget[] {
  const { isGlobal, targetLabel, target, globalState, repoRead, drift } =
    params;

  if (isGlobal) {
    if (globalState === undefined) {
      return [
        {
          pending: undefined,
          label: targetLabel,
          target,
          deployed: { status: "pending" },
          primitives: [],
          drift,
        },
      ];
    }
    return globalToolTargets(globalState, drift);
  }

  return [repoTarget({ label: targetLabel, target, read: repoRead, drift })];
}
