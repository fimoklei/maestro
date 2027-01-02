import type { BulkDeployReport, WriteReport } from "@maestro/core";
import { useQueries } from "@tanstack/react-query";
import { useState } from "react";
import { GLOBAL, NO_TOOL_DETECTED } from "../deploy-state/deploy-state-copy";
import {
  currentHead,
  type DeployStateRead,
} from "../deploy-state/deployed-view";
import type { DeployStateNotice } from "../deploy-state/notice-copy";
import {
  deployAttentionNotice,
  deployNotice,
  deployNoticeFor,
  deployRecoveryFor,
} from "../deploy-state/notice-copy";
import { RETRY_DEPLOY } from "../deploy-state/release-head-copy";
import { editedCopyMark } from "../deploy-state/removal-reading";
import type { SkillMark } from "../deploy-state/skill-mark";
import { UpdateTargetAction } from "../deploy-state/update-target-action";
import {
  deployStateQueryOptions,
  useDeployState,
} from "../deploy-state/use-deploy-state";
import {
  type GlobalDeployStateView,
  useGlobalDeployState,
} from "../deploy-state/use-global-deploy-state";
import { useRetryOperation } from "../deploy-state/use-retry-operation";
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
import type { NoticeContent } from "../ui/notice";
import type { ReportGroup, ReportRowAction } from "../ui/report";
import { useScreenWrites, useWriteAction } from "../ui/use-write-action";
import { BulkDeployDialog } from "./bulk-deploy-dialog";
import {
  type BulkDeployReportView,
  bulkDeployReportView,
} from "./bulk-deploy-report-view";
import {
  type BulkDeployRunState,
  ranWith,
  readBackIn,
  redeployedIn,
} from "./bulk-deploy-run-state";
import { bulkDeploySkillGroups } from "./bulk-deploy-skill-groups";
import { globalToolTargets, repoTarget } from "./deployment-target-rows";
import {
  duplicateCheck,
  scopeReading,
  splitByDuplicate,
} from "./duplicate-copies";
import { planBulkDeploy } from "./plan-bulk-deploy";
import {
  bulkDeployDescription,
  bulkDeployDescriptionWithDuplicates,
  bulkDeployDidNotRun,
  DEPLOY_SKILLS,
  DEPLOYED_ELSEWHERE,
  globalOptionLabel,
  leftOutNote,
  NO_SKILL_TO_DEPLOY,
  NO_TARGET_CHOSEN,
  scopeNotCheckedNotice,
  TARGETS_LOADING,
} from "./skills-copy";
import { useBulkDeploy, useDeployAgain } from "./use-bulk-deploy";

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
      <Button variant="primary" onClick={() => setOpen(true)}>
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

type ReportPress = "row" | "again" | "retry";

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
  const [kept, setKept] = useState<ReadonlySet<string>>(new Set());
  const [lastPress, setLastPress] = useState<ReportPress | null>(null);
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
          mark: markOf(null),
        },
  );
  // A new run or a new target leaves every earlier write's outcome behind.
  const startOver = (next: BulkDeployRunState) => {
    bulk.reset();
    again.reset();
    retry.reset();
    setRun(next);
  };
  const readBack = ({ report }: { report?: WriteReport }) =>
    setRun((current) => readBackIn(current, report));
  // The Report states the run, its request failure included.
  const bulkWrite = useWriteAction(bulk, {
    screen,
    action: "deploy",
    subject: () => null,
    failure: () => null,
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
  const otherRepoReads = useQueries({
    queries: repoPaths.map((path) => ({
      ...deployStateQueryOptions(path),
      enabled: registryReady && isGlobal,
    })),
  });
  const repoDrift = useDrift(
    repoSelected ? selected : "",
    registryReady && repoSelected,
  );
  const globalDrift = useGlobalDrift(registryReady && isGlobal);
  const deployState = isGlobal ? globalDeployState : repoDeployState;
  const rawDrift = isGlobal ? globalDrift : repoDrift;
  const drift = driftViewModel(rawDrift, currentHead(deployState));
  // The plan waits rather than guessing, or every skill reads "not deployed" and
  // gets a pointless reinstall.
  const targetLoading =
    chosenRun !== null &&
    registryReady &&
    (deployState.data === undefined || rawDrift.isPending);

  const otherReads =
    chosenRun === null
      ? []
      : isGlobal
        ? otherRepoReads.map((read, index) => ({
            label: repoTargetName(repoPaths[index] ?? "", repoPaths),
            read,
          }))
        : [{ label: GLOBAL, read: globalDeployState }];
  const otherScope = otherReads.map(({ label, read }) =>
    scopeReading(label, read),
  );
  const otherScopeLoading = otherScope.some(({ state }) => state === "reading");
  const rereading =
    chosenRun !== null &&
    [deployState, ...otherReads.map(({ read }) => read)].some(
      (read) => read.isFetching,
    );

  const globalTools = globalDeployState.data?.detectedTools;
  const globalDisabled = globalTools !== undefined && globalTools.length === 0;

  const runTargets =
    chosenRun === null || targetLoading
      ? null
      : chosenBulkDeployTargets({
          isGlobal,
          targetLabel: chosenRun.label,
          target: chosenRun.target,
          globalState: globalDeployState.data,
          repoRead: repoDeployState,
          drift,
        });
  // The one plan the dialog shows and the run follows, so they cannot disagree.
  const plan =
    runTargets === null || otherScopeLoading
      ? null
      : planBulkDeploy(stagedNames, runTargets);
  const { duplicates, unchecked } = duplicateCheck({
    names: plan === null ? [] : stagedNames,
    onTarget: deployState.isError
      ? []
      : (deployState.data?.primitives ?? []).map(({ name }) => name),
    otherScope,
  });
  const split = splitByDuplicate(plan?.toDeploy ?? [], duplicates, kept);
  const preview =
    plan === null
      ? null
      : { ...plan, toDeploy: split.sent, leftOut: split.leftOut };
  const markOf = (names: readonly string[] | null): SkillMark =>
    editedCopyMark(
      (runTargets ?? []).flatMap((each) =>
        each.primitives
          .filter(
            (primitive) => names === null || names.includes(primitive.name),
          )
          .map((primitive) => primitive.copy),
      ),
    );
  const forced = forceDeploy.variables ? [forceDeploy.variables.name] : [];
  // The Report states the reinstall: its row moves to Deployed.
  const forceWrite = useWriteAction(forceDeploy, {
    screen,
    action: "deploy",
    subject: () => null,
    failure: (error) => ({
      ...deployNotice(error, markOf(forced), forced),
      level: "error" as const,
    }),
  });
  const heldAgain = again.variables?.held.map((row) => row.name) ?? [];
  // The Report states the run again: held rows move to Deployed.
  const againWrite = useWriteAction(again, {
    screen,
    action: "deploy",
    subject: () => null,
    failure: (error) => ({
      ...deployNotice(error, markOf(heldAgain), heldAgain),
      level: "error" as const,
    }),
  });

  const failures: Record<ReportPress, NoticeContent | null> = {
    row: forceWrite.failure,
    again: againWrite.failure,
    retry:
      chosenRun === null ? null : retryFailure(retry.failure(chosenRun.target)),
  };

  const onDeploy = () => {
    if (chosenRun === null || preview === null) return;
    startOver(ranWith(preview));
    if (preview.toDeploy.length > 0) {
      bulkWrite.run(
        { names: preview.toDeploy, target: chosenRun.target },
        { onSuccess: readBack },
      );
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
          latest: run.latest,
          retryLanded: retry.landed(chosenRun.target) !== null,
          targetLabel: chosenRun.label,
          requestFailed: bulk.isError,
          heldRun: again.data === undefined ? null : (bulk.data ?? null),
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
      skills={bulkDeploySkillGroups(
        stagedNames,
        plan === null
          ? null
          : {
              toDeploy: split.plain,
              duplicates,
              skippedClean: plan.skippedClean,
            },
      )}
      duplicates={
        duplicates.length === 0
          ? null
          : {
              deployCount: split.sent.length,
              checked: kept,
              onToggle: (key) => setKept(toggled(kept, key)),
            }
      }
      unchecked={
        unchecked.length === 0
          ? null
          : {
              level: "warning",
              ...scopeNotCheckedNotice(unchecked, stagedNames.length),
            }
      }
      description={
        preview === null || chosenRun === null
          ? null
          : duplicates.length === 0
            ? bulkDeployDescription(preview.toDeploy.length, chosenRun.label)
            : bulkDeployDescriptionWithDuplicates({
                count: preview.toDeploy.length,
                target: chosenRun.label,
                otherScope: isGlobal ? "repos" : "global",
              })
      }
      writesTo={
        isGlobal && globalDeployState.data
          ? writesToGroup(globalDeployState.data.folders)
          : null
      }
      onSelect={(value) => {
        startOver({ phase: "choosing" });
        setKept(new Set());
        setChosen(value);
      }}
      unavailable={
        !registryReady || targetLoading || rereading
          ? TARGETS_LOADING
          : selected === null
            ? NO_TARGET_CHOSEN
            : isGlobal && globalDisabled
              ? NO_TOOL_DETECTED
              : duplicates.length > 0 && split.sent.length === 0
                ? NO_SKILL_TO_DEPLOY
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
              heading: view.heading,
              writtenTo: view.writtenTo,
              notice: view.hold?.notice ?? null,
              stoppedHalfway: view.stoppedHalfway,
              action:
                view.hold !== null
                  ? {
                      label: DEPLOY_AGAIN,
                      onRun: () => {
                        setLastPress("again");
                        againWrite.run(
                          {
                            target: chosenRun.target,
                            held: view.hold?.held ?? [],
                          },
                          { onSuccess: readBack },
                        );
                      },
                    }
                  : view.retry
                    ? {
                        label: RETRY_DEPLOY,
                        onRun: () => {
                          setLastPress("retry");
                          retry.run(chosenRun.target, readBack);
                        },
                      }
                    : null,
              groups: bulkDeployReportGroups({
                view,
                leftOut: run.phase === "ran" ? (run.plan.leftOut ?? []) : [],
                force: {
                  run: (name, confirmedCopyReceipt) => {
                    setLastPress("row");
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
                    );
                  },
                  running: forceDeploy.isPending
                    ? forceDeploy.variables.name
                    : null,
                },
                onUpdate: (add) => setRun({ phase: "updating", add }),
                markOf,
              }),
            }
      }
      reportFailure={lastPress === null ? null : failures[lastPress]}
      onDeploy={onDeploy}
      onClose={close}
    />
  );
}

const toggled = (kept: ReadonlySet<string>, key: string) => {
  const next = new Set(kept);
  if (!next.delete(key)) next.add(key);
  return next;
};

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
  leftOut: readonly string[];
  force: Force;
  /** Update target priced with this skill: the release move the deploy lacked (#955). */
  onUpdate?: (name: string) => void;
  markOf: (names: readonly string[]) => SkillMark;
}): ReportGroup[] {
  const { view, leftOut, force, onUpdate, markOf } = input;
  return [
    {
      tone: "failed",
      label: "Failed",
      landed: false,
      rows: view.failed.flatMap((line) => {
        const problem = {
          tone: "failed" as const,
          ...deployNoticeFor(line, markOf(line.names)),
        };
        return line.names.map((name) => ({ name, problem }));
      }),
    },
    {
      tone: "attention",
      label: "Attention",
      landed: false,
      rows:
        view.hold !== null
          ? view.hold.names.map((name) => ({
              name,
              problem: "in-bar" as const,
            }))
          : view.attention.map((row) => ({
              name: row.name,
              problem: {
                tone: "attention" as const,
                ...deployAttentionNotice(row, markOf([row.name])),
              },
              action: row.forceable
                ? deployAgain(row.name, row.copyReceipt, force)
                : recoveryAction(row, onUpdate),
            })),
    },
    {
      tone: "neutral",
      label: DEPLOYED_ELSEWHERE,
      landed: false,
      rows: leftOut.map((name) => ({ name })),
      note: leftOutNote(leftOut.length),
    },
    {
      tone: "neutral",
      label: "Already up to date",
      landed: false,
      rows: view.skipped.map((name) => ({ name })),
    },
    {
      tone: "good",
      label: "Deployed",
      landed: true,
      rows: view.deployed.map((row) => ({
        name: row.name,
        version: row.version,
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
