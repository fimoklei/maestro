import type { PendingMovement, ReleasePlan, SemverStep } from "@maestro/core";
import { useState } from "react";
import { NOT_RELEASED_YET, ORIGIN_FACT } from "../ui/band-copy";
import { loadingText } from "../ui/busy-copy";
import { ChoiceCards } from "../ui/choice-cards";
import { PUBLISH_RELEASE } from "../ui/control-labels";
import { Dialog } from "../ui/dialog";
import { Fact } from "../ui/fact";
import { Notice, type NoticeContent, type Problem } from "../ui/notice";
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
  skillCheckProblem,
  skillChecksNotice,
  unmergedChangeProblem,
} from "./dialog-copy";
import type { InFlightItem } from "./harness-view-model";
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
  inFlight: readonly InFlightItem[];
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
      announce={false}
      description={
        plan === null || step === null ? null : plan.delta.length === 0 ? (
          EMPTY_RELEASE_PLAN[
            plan.previousTag === null ? "unreleased" : "released"
          ]
        ) : (
          <PhraseText copy={releaseDescription(plan.versions[step])} />
        )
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
            publishAnswered={publishing || publishError !== null}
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

const findingSentence = (finding: ReleasePlan["findings"][number]) =>
  phrase`${named(finding.skill)} ${FINDING_TEXT[finding.problem]}`;

const sameItem = (one: InFlightItem, other: InFlightItem) =>
  one.type === other.type &&
  (one.type === "categories" || one.name === other.name);

function PlanBelow({
  origin,
  plan,
  inFlight,
  publishAnswered,
}: {
  origin: string;
  plan: ReleasePlan;
  inFlight: readonly InFlightItem[];
  publishAnswered: boolean;
}) {
  const isShown = (item: InFlightItem) =>
    plan.delta.some((movement) => sameItem(item, movement));
  const findingsElsewhere = plan.findings.filter(
    ({ skill }) => !isShown({ type: "skill", name: skill }),
  );
  const inFlightElsewhere = inFlight.filter((item) => !isShown(item));
  const problemsOf = (movement: PendingMovement): Problem[] => [
    ...plan.findings
      .filter(({ skill }) => sameItem({ type: "skill", name: skill }, movement))
      .map(({ problem }) => skillCheckProblem(problem)),
    ...inFlight
      .filter((item) => sameItem(item, movement))
      .map(({ type }) => unmergedChangeProblem(type)),
  ];
  return (
    <>
      {plan.delta.length === 0 ? null : (
        <ReleaseDelta movements={plan.delta} problemsOf={problemsOf} />
      )}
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
          trigger={publishAnswered ? "reread" : "load"}
          notice={rootSkillFileNotice(plan.defaultBranch)}
        />
      ) : null}
      <Notice
        trigger="load"
        notice={inFlightNotice(inFlightElsewhere.map(({ name }) => name))}
      />
      <Notice
        trigger="load"
        notice={
          findingsElsewhere.length === 0
            ? null
            : skillChecksNotice(
                plan.blocked === null ? "publish" : "publish-blocked",
                findingsElsewhere.map(findingSentence),
              )
        }
      />
    </>
  );
}
