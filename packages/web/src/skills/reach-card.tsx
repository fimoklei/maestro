import type { SkillDeployment } from "../inventory/skill-deployments";
import { MachineValue } from "../ui/machine-value";
import { StatusBadge } from "../ui/status-badge";
import { stepRuns } from "../ui/step-runs";
import {
  deployedToLine,
  moreTargetsLine,
  SOME_TARGETS_NOT_READ,
} from "./skills-copy";

// The row's hover card: the Status and Targets cells expanded. It never holds
// the only copy — the detail pane lists every target (#992).
const SHOWN = 3;

// What a card row reads: the target, its release, the detail pane's mark.
type TargetReading = Pick<
  SkillDeployment,
  "label" | "release" | "mark" | "step"
>;

export function ReachCard({
  count,
  deployments,
  unreadable,
}: {
  /** The Targets number, so the card and the column never disagree. */
  count: number;
  deployments: TargetReading[];
  unreadable: boolean;
}) {
  const more = deployments.length - SHOWN;
  return (
    <>
      <p className="m-0 text-gray-12">{deployedToLine(count)}</p>
      {deployments.length > 0 ? (
        <div className="mt-inline">
          {stepRuns(
            deployments
              .slice(0, SHOWN)
              .map((deployment) =>
                deployment.step === null
                  ? { deployment }
                  : { deployment, step: deployment.step },
              ),
          ).map((run) => (
            <div key={run.rows[0]?.row.deployment.label}>
              <ul className="m-0 list-none p-0">
                {run.rows.map(({ row }) => (
                  <TargetReadingRow
                    key={row.deployment.label}
                    deployment={row.deployment}
                  />
                ))}
              </ul>
              {run.step === undefined ? null : (
                <p className="m-0 text-gray-12">{run.step}</p>
              )}
            </div>
          ))}
        </div>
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
    <li className="flex h-row items-center gap-inline">
      <span className="min-w-0 flex-1 truncate text-gray-12">
        {deployment.label}
      </span>
      <MachineValue>{deployment.release}</MachineValue>
      {deployment.mark ? (
        <StatusBadge reading={deployment.mark} busy={false} />
      ) : null}
    </li>
  );
}
