import { waitingChangeCopy } from "../inventory/waiting-change-copy";
import type { DataTableCardContent } from "../ui/data-table-card";
import { FactList, FactRow } from "../ui/fact-list";
import { ReachCard } from "./reach-card";
import type { SkillRow } from "./skills-columns";

export const reachCardContent = (
  row: SkillRow,
): DataTableCardContent | null => {
  if (row.status === null) return null;
  const deletionCopy =
    row.waiting?.change === "deletion"
      ? waitingChangeCopy(row, row.waiting)
      : null;
  const reach = (
    <ReachCard
      key="reach"
      count={row.targets ?? 0}
      deployments={row.deployments}
      state={deletionCopy === null ? row.state : null}
      unreadable={row.unreadable}
    />
  );
  return {
    reading: row.status,
    body:
      deletionCopy === null
        ? [reach]
        : [
            <FactList key="stage" size="meta">
              {deletionCopy.facts.map((fact) => (
                <FactRow key={fact.label} label={fact.label} wrap>
                  {fact.value}
                </FactRow>
              ))}
            </FactList>,
            deletionCopy.line,
            reach,
          ],
    readAge: row.readAge,
  };
};
