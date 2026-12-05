import type { ReleasePlan, SemverStep } from "@maestro/core";
import { useId, useState } from "react";
import { NOT_RELEASED_YET, ORIGIN_FACT } from "../ui/band-copy";
import { loadingText } from "../ui/busy-copy";
import { ChoiceCards } from "../ui/choice-cards";
import { PUBLISH_RELEASE } from "../ui/control-labels";
import { Dialog } from "../ui/dialog";
import { Fact } from "../ui/fact";
import { Notice, type NoticeContent } from "../ui/notice";
import { machine, named, phrase } from "../ui/phrase";
import { PhraseText } from "../ui/phrase-text";
import { StatusLine } from "../ui/status-line";
import {
  EMPTY_RELEASE_PLAN,
  FINDING_TEXT,
  inFlightNotice,
  ROOT_SKILL_FILE,
  releaseDescription,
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

const STEPS: readonly { value: SemverStep; label: string }[] = [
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
  const blockId = useId();
  // The origin's last path segment; the card names the whole origin.
  const repoName = origin.slice(origin.lastIndexOf("/") + 1);
  if (planId !== shownPlanId) {
    setShownPlanId(planId);
    setChosenStep(null);
  }
  const plan = load.kind === "ready" ? load.plan : null;
  const step = chosenStep ?? plan?.proposedStep ?? null;

  return (
    <Dialog
      title={`${PUBLISH_RELEASE} for ${repoName}`}
      version={null}
      description={
        plan === null || step === null ? null : plan.delta.length === 0 ? (
          EMPTY_RELEASE_PLAN[
            plan.previousTag === null ? "unreleased" : "released"
          ]
        ) : plan.blocked === null ? (
          <PhraseText
            copy={releaseDescription(plan.defaultBranch, plan.versions[step])}
          />
        ) : null
      }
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
        plan !== null && plan.delta.length > 0 && plan.blocked !== null
          ? blockId
          : null
      }
      fieldsChanged={chosenStep !== null}
      band={
        plan === null || step === null || plan.blocked !== null ? null : (
          <ChoiceCards
            label="Version step"
            options={STEPS.map(({ value, label }) => ({
              value,
              label,
              detail: plan.versions[value],
            }))}
            value={step}
            onChange={setChosenStep}
            // Maestro's proposal is a fact about the delta, so it stands
            // unchanged beside whatever the author picks.
            note={phrase`Suggested: ${machine(plan.versions[plan.proposedStep])}. ${plan.reason}`}
          />
        )
      }
      below={
        plan === null ? null : (
          <PlanBelow
            origin={origin}
            plan={plan}
            inFlight={inFlight}
            blockId={blockId}
          />
        )
      }
      onClose={onClose}
    >
      {load.kind === "loading" ? (
        <StatusLine>{loadingText("release plan")}</StatusLine>
      ) : null}
    </Dialog>
  );
}

function PlanBelow({
  origin,
  plan,
  inFlight,
  blockId,
}: {
  origin: string;
  plan: ReleasePlan;
  inFlight: readonly string[];
  blockId: string;
}) {
  return (
    <>
      {plan.delta.length === 0 ? null : <ReleaseDelta movements={plan.delta} />}
      <dl className="m-0 flex flex-wrap gap-x-panel gap-y-cell">
        <Fact label={ORIGIN_FACT} value={origin} title={origin} />
        <Fact
          label="Previous tag"
          value={plan.previousTag ?? NOT_RELEASED_YET}
        />
        {/* The whole commit: a short hash is not the exact revision, and
            need not be unique in a repository this size (#519). */}
        <Fact label="Revision" value={plan.revision} wrap />
      </dl>
      {plan.blocked === "root-skill-file" ? (
        <Notice
          id={blockId}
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
