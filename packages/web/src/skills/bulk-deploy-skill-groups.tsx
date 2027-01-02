import type { GroupedListGroup } from "../ui/grouped-list";
import { PhraseText } from "../ui/phrase-text";
import type { DuplicateCopy } from "./duplicate-copies";
import {
  deployedElsewhereLegend,
  deployedToPlacesLine,
  toDeployLegend,
  upToDateLegend,
} from "./skills-copy";

const rows = (names: readonly string[]) =>
  names.map((name) => ({ key: name, name }));

export function bulkDeploySkillGroups(
  stagedNames: readonly string[],
  plan: {
    toDeploy: readonly string[];
    duplicates: readonly DuplicateCopy[];
    skippedClean: readonly string[];
  } | null,
): GroupedListGroup[] {
  if (plan === null) {
    return [
      {
        tone: "neutral",
        legend: null,
        rows: rows(stagedNames),
      },
    ];
  }
  return [
    {
      tone: "neutral",
      boxes: "none",
      legend: toDeployLegend(plan.toDeploy.length),
      rows: rows(plan.toDeploy),
    },
    {
      tone: "attention",
      legend: deployedElsewhereLegend(plan.duplicates.length),
      rows: plan.duplicates.map(({ key, name, places }) => ({
        key,
        name,
        sentence: <PhraseText copy={deployedToPlacesLine(places)} />,
      })),
    },
    {
      tone: "neutral",
      boxes: "none",
      legend: upToDateLegend(plan.skippedClean.length),
      rows: rows(plan.skippedClean),
    },
  ];
}
