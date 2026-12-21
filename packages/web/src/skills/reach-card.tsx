import type { SkillDeployment } from "../inventory/skill-deployments";
import type { SkillState } from "../inventory/skill-status";
import { cn } from "../ui/cn";
import { MachineValue } from "../ui/machine-value";
import { PhraseText } from "../ui/phrase-text";
import { StatusBadge } from "../ui/status-badge";
import {
  deployedToLine,
  moreTargetsLine,
  SOME_TARGETS_NOT_READ,
  skillStateLine,
} from "./skills-copy";

// The row's hover card: the Status and Targets cells expanded. It never holds
// the only copy — the detail pane lists every target (#992).
const SHOWN = 3;

// What a card row reads: the target, its release, the detail pane's mark.
type TargetReading = Pick<SkillDeployment, "label" | "release" | "mark">;

export function ReachCard({
  count,
  deployments,
  state,
  unreadable,
}: {
  /** The Targets number, so the card and the column never disagree. */
  count: number;
  deployments: TargetReading[];
  state: SkillState | null;
  unreadable: boolean;
}) {
  const more = deployments.length - SHOWN;
  const sentenceCountsTargets =
    state?.kind === "local-edits" || state?.kind === "behind";
  return (
    <>
      {state === null ? null : (
        <p className="m-0 text-gray-12">
          <PhraseText copy={skillStateLine(state)} />
        </p>
      )}
      {sentenceCountsTargets ? null : (
        <p className={cn("m-0 text-gray-12", state !== null && "mt-inline")}>
          {deployedToLine(count)}
        </p>
      )}
      {deployments.length > 0 ? (
        <ul className="m-0 mt-inline grid list-none grid-cols-[minmax(0,1fr)_auto_auto] gap-x-inline p-0">
          {deployments.slice(0, SHOWN).map((deployment) => (
            <TargetReadingRow key={deployment.label} deployment={deployment} />
          ))}
        </ul>
      ) : null}
      {more > 0 ? (
        <p className="m-0 mt-inline text-gray-12">{moreTargetsLine(more)}</p>
      ) : null}
      {unreadable ? (
        <p className="m-0 mt-inline text-gray-12">{SOME_TARGETS_NOT_READ}</p>
      ) : null}
    </>
  );
}

// One target: its name, the release it follows, its mark.
function TargetReadingRow({ deployment }: { deployment: TargetReading }) {
  return (
    <li className="col-span-full grid h-row grid-cols-subgrid items-center justify-items-start">
      <span className="min-w-0 justify-self-stretch truncate text-gray-12">
        {deployment.label}
      </span>
      <MachineValue>{deployment.release}</MachineValue>
      {deployment.mark ? (
        <StatusBadge reading={deployment.mark} busy={false} />
      ) : null}
    </li>
  );
}
