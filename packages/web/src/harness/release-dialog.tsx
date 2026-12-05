import type { ReleasePlan, SemverStep } from "@maestro/core";
import { useId, useState } from "react";
import { NOT_RELEASED_YET, ORIGIN_FACT } from "../ui/band-copy";
import { loadingText } from "../ui/busy-copy";
import { Card } from "../ui/card";
import { PUBLISH_RELEASE } from "../ui/control-labels";
import { Dialog } from "../ui/dialog";
import { Fact } from "../ui/fact";
import { Notice, type NoticeContent } from "../ui/notice";
import { machine, named, phrase } from "../ui/phrase";
import { PhraseText } from "../ui/phrase-text";
import { SegmentedControl } from "../ui/segmented-control";
import { StatusLine } from "../ui/status-line";
import {
  EMPTY_RELEASE_PLAN,
  FINDING_TEXT,
  inFlightNotice,
  ROOT_SKILL_FILE,
  rootSkillFileNotice,
  skillChecksNotice,
} from "./dialog-copy";
import { NOTHING_TO_RELEASE } from "./notice-copy";
import { ReleaseDelta } from "./release-delta";

// Loading and error travel with the plan so the modal stays mounted: a focus
// trap that unmounts between states loses the author's place.
export type ReleasePlanLoad =
  | { kind: "loading" }
  | { kind: "error"; notice: NoticeContent }
  | { kind: "ready"; plan: ReleasePlan };

const STEP_SEGMENTS: readonly { value: SemverStep; label: string }[] = [
  { value: "patch", label: "Patch" },
  { value: "minor", label: "Minor" },
  { value: "major", label: "Major" },
];

export function ReleaseDialog({
  origin,
  load,
  inFlight,
  onClose,
  onPublish,
  publishing,
  publishError,
}: {
  origin: string;
  load: ReleasePlanLoad;
  /** Pending release items with a newer change still in review or proposal. */
  inFlight: readonly string[];
  onClose: () => void;
  onPublish: (step: SemverStep, plan: ReleasePlan) => void;
  publishing: boolean;
  publishError: NoticeContent | null;
}) {
  const [chosenStep, setChosenStep] = useState<SemverStep | null>(null);
  // A step chosen against one previous tag names a different release under
  // the recomputed one, so the choice is dropped with the plan it belonged
  // to (#521).
  const planId =
    load.kind === "ready"
      ? [
          load.plan.previousTag,
          load.plan.previousTagCommit,
          load.plan.revision,
        ].join("@")
      : null;
  const [shownPlanId, setShownPlanId] = useState(planId);
  const leadId = useId();
  // The origin's last path segment; the card names the whole origin.
  const repoName = origin.slice(origin.lastIndexOf("/") + 1);
  if (planId !== shownPlanId) {
    setShownPlanId(planId);
    setChosenStep(null);
  }

  return (
    <Dialog
      title={`${PUBLISH_RELEASE} for ${repoName}`}
      version={null}
      description={null}
      phase={publishing ? "running" : "idle"}
      // It pushes a tag to GitHub, so it is confirmed like a deletion.
      action={{
        label: PUBLISH_RELEASE,
        verb: "publish",
        tone: "danger",
        unavailable:
          load.kind === "loading"
            ? loadingText("release plan")
            : load.kind === "error"
              ? load.notice.label
              : load.plan.blocked === "empty-delta"
                ? NOTHING_TO_RELEASE
                : load.plan.blocked === "root-skill-file"
                  ? rootSkillFileNotice(load.plan.defaultBranch).label
                  : null,
        onRun: () =>
          load.kind === "ready" &&
          onPublish(chosenStep ?? load.plan.proposedStep, load.plan),
      }}
      failure={
        // The plan's own notice already states this refusal, with the branch.
        load.kind === "ready" &&
        load.plan.blocked === "root-skill-file" &&
        publishError?.label === ROOT_SKILL_FILE
          ? null
          : (publishError ?? (load.kind === "error" ? load.notice : null))
      }
      // A plan blocked with changes has no version; the notice that states
      // its block describes it.
      describedBy={
        load.kind !== "ready"
          ? null
          : load.plan.delta.length === 0
            ? leadId
            : load.plan.blocked === null
              ? `${leadId}-label ${leadId}-version`
              : `${leadId}-block`
      }
      fieldsChanged={chosenStep !== null}
      band={null}
      below={null}
      onClose={onClose}
    >
      {load.kind === "loading" ? (
        <StatusLine>{loadingText("release plan")}</StatusLine>
      ) : load.kind === "ready" ? (
        <PlanBody
          origin={origin}
          plan={load.plan}
          inFlight={inFlight}
          step={chosenStep ?? load.plan.proposedStep}
          onStepChange={setChosenStep}
          leadId={leadId}
        />
      ) : null}
    </Dialog>
  );
}

// Every version comes from the plan's map, so the browser never re-derives
// semver.
function PlanBody({
  origin,
  plan,
  inFlight,
  step,
  onStepChange,
  leadId,
}: {
  origin: string;
  plan: ReleasePlan;
  inFlight: readonly string[];
  step: SemverStep;
  onStepChange: (step: SemverStep) => void;
  leadId: string;
}) {
  const empty = plan.delta.length === 0;
  return (
    <>
      <Card padded>
        <dl className="flex flex-wrap gap-x-panel gap-y-cell">
          <Fact label={ORIGIN_FACT} value={origin} title={origin} />
          <Fact
            label="Previous tag"
            value={plan.previousTag ?? NOT_RELEASED_YET}
          />
          {/* The whole commit: a short hash is not the exact revision, and
              need not be unique in a repository this size (#519). */}
          <Fact label="Revision" value={plan.revision} wrap />
        </dl>
        {/* A blocked plan has no version to release. */}
        {plan.blocked !== null ? null : (
          <div className="mt-panel flex flex-wrap items-end justify-between gap-x-panel gap-y-cell">
            <div className="flex flex-col gap-tight">
              <span
                id={`${leadId}-label`}
                className="font-ui text-gray-11 text-meta"
              >
                Releasing as
              </span>
              <span
                id={`${leadId}-version`}
                className="font-mono text-gray-12 text-title"
              >
                {plan.versions[step]}
              </span>
              {/* Maestro's proposal is a fact about the delta, so it stands
                unchanged beside whatever the author picks. */}
              <span className="font-ui text-meta text-gray-11">
                <PhraseText
                  copy={phrase`Suggested: ${machine(plan.versions[plan.proposedStep])}. ${plan.reason}`}
                />
              </span>
            </div>
            <SegmentedControl
              label="Version step"
              segments={STEP_SEGMENTS}
              value={step}
              onChange={onStepChange}
            />
          </div>
        )}
      </Card>
      {empty ? (
        <p id={leadId} className="m-0 text-gray-11">
          {
            EMPTY_RELEASE_PLAN[
              plan.previousTag === null ? "unreleased" : "released"
            ]
          }
        </p>
      ) : (
        <ReleaseDelta movements={plan.delta} />
      )}
      {plan.blocked === "root-skill-file" ? (
        <Notice
          id={`${leadId}-block`}
          trigger="load"
          notice={rootSkillFileNotice(plan.defaultBranch)}
        />
      ) : null}
      <Notice trigger="load" notice={inFlightNotice(inFlight)} />
      <Notice
        trigger="load"
        notice={
          plan.findings.length === 0
            ? null
            : skillChecksNotice(
                "publish",
                plan.findings.map(
                  (finding) =>
                    phrase`${named(finding.skill)} ${FINDING_TEXT[finding.problem]}`,
                ),
              )
        }
      />
    </>
  );
}
