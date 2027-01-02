import { GLOBAL } from "../deploy-state/deploy-state-copy";
import { copyChipText } from "../deploy-state/release-head-copy";
import { targetCount } from "../inventory/inventory-copy";
import type { SkillState } from "../inventory/skill-status";
import { ofTotal } from "../ui/band-copy";
import {
  IMPORT_LOCAL_EDITS,
  IMPORT_SKILLS,
  rereadLabel,
  UPDATE_TARGET,
} from "../ui/control-labels";
import type { NoticeCopy } from "../ui/notice";
import {
  type Copy,
  machine,
  named,
  namedList,
  type Phrase,
  phrase,
  plainText,
} from "../ui/phrase";
import { CLEAR_FILTERS } from "../ui/view-options-copy";

// Empty is an offer, not a failure: the action is the one step that fills the list.
export const NO_RELEASED_SKILLS = {
  title: "No released skills yet",
  description: `Select ${IMPORT_SKILLS} on the Harness screen to add skills to the Harness.`,
};

// The Skills band 2 and table (#1040).
export const SEARCH_LABEL = "Search Skills";
// The selection column, which Deploy and Set category on the selection bar act on.
export const SELECT_SKILLS = "Select skills";
export const selectSkillLabel = (name: string) => `Select ${name}`;
export const SELECT_ALL_SKILLS = "Select all skills";

// The selection bar's action and the dialog it opens (#992, #1042).
export const DEPLOY_SKILLS = "Deploy skills";
export const bulkDeployTitle = (count: number): string =>
  `Deploy ${count} ${count === 1 ? "skill" : "skills"}`;
export const BULK_DEPLOY_TARGET = "Target";
export const CHOOSE_A_TARGET = "Choose a target";
export const bulkDeployDidNotRun = (target: string) =>
  `Deploy to ${target} didn't run`;
export const BULK_DEPLOY_NO_ANSWER =
  "The Maestro server didn't respond. Deploy to this target again.";
export const TARGETS_LOADING = "Loading targets…";
export const NO_TARGET_CHOSEN = "Choose a target.";
const countedLegend = (label: string, count: number): string =>
  `${label} · ${count}`;
export const toDeployLegend = (count: number): string =>
  countedLegend("To deploy", count);
export const upToDateLegend = (count: number): string =>
  countedLegend("Already up to date", count);
const everySkillUpToDate = (target: string): Phrase =>
  phrase`Every skill is already up to date on ${named(target)}`;
export const bulkDeployDescription = (count: number, target: string): Copy =>
  count === 0
    ? phrase`${everySkillUpToDate(target)}.`
    : phrase`Deploys ${count} ${count === 1 ? "skill" : "skills"} to ${named(target)}. Deploy skips skills that are already up to date.`;

export const NO_SKILL_TO_DEPLOY = "Select a skill to deploy.";
export const DEPLOYED_ELSEWHERE = "Already deployed elsewhere";
export const deployedElsewhereLegend = (count: number): string =>
  countedLegend(DEPLOYED_ELSEWHERE, count);
export const deployedToPlacesLine = (places: readonly string[]): Copy =>
  phrase`Deployed to ${namedList(places)}`;
export const bulkDeployDescriptionWithDuplicates = (input: {
  count: number;
  target: string;
  otherScope: "global" | "repos";
}): Copy => {
  const skills =
    input.count === 0
      ? "no skills"
      : `${input.count} ${input.count === 1 ? "skill" : "skills"}`;
  const place = input.otherScope === "global" ? GLOBAL : "a repository";
  return phrase`Deploys ${skills} to ${named(input.target)}. Deploy skips skills already deployed to ${place} unless you select them.`;
};
export const scopeNotCheckedNotice = (
  places: readonly string[],
  count: number,
): NoticeCopy => ({
  label: `Couldn't check ${plainText(namedList(places))}`,
  message: `${count === 1 ? "This skill" : "These skills"} may already be deployed there.`,
});
export const leftOutNote = (count: number): string =>
  `Deploy skipped ${count === 1 ? "this skill" : "these skills"} because you didn't select ${count === 1 ? "it" : "them"}.`;

export const bulkDeployReportHeading = (
  deployed: number,
  tried: number,
  target: string,
): string =>
  tried === 0
    ? plainText(everySkillUpToDate(target))
    : `Deployed ${deployed} of ${tried} ${tried === 1 ? "skill" : "skills"} to ${target}`;

// The bulk Remove dialog's title (#1436), in one and many.
export const bulkRemoveTitle = (skillName: string, count: number): string =>
  `Remove ${skillName} from ${targetCount(count)}`;

// The bulk Remove dialog and its Report (#1436): every count in one and many.
export const checkingTargetsLine = (total: number, answered: number): string =>
  `Checking ${targetCount(total)} — ${answered} answered`;
export const bulkRemoveReportHeading = (
  removed: number,
  total: number,
): string =>
  removed === total
    ? `Removed from ${targetCount(total)}`
    : `Removed from ${removed} of ${targetCount(total)}`;

// The bulk Remove dialog's targets where a removal loses no work.
export const targetsWithoutLocalEditsNotice = (count: number): NoticeCopy => ({
  label: `${targetCount(count)} without local edits`,
  message: "Only the deployed files are removed.",
});

// The bulk Remove dialog's confirm: the targets it walks.
export const removeFromCountLabel = (count: number): string =>
  `Remove from ${targetCount(count)}`;

// The bulk-deploy picker's Global option. Several tools read one folder, so it
// names no tool: Writes to names the folders. Empty = zero detected tools (#134).
export const globalOptionLabel = (tools: readonly string[] | undefined) =>
  tools?.length === 0 ? "Global (no tool detected)" : GLOBAL;

export const NO_SEARCH_MATCH = {
  title: "No skills match the search",
  description: "Clear the search box to see every skill.",
};
export const NO_FILTER_MATCH = {
  title: "No skills match the filters",
  description: `${CLEAR_FILTERS} to show the skills.`,
};

// Band 2's count of skills (#1480).
export const SKILLS_FACT = "Skills";
/** The Skills fact: `X of N` once a search or filter hides a skill. */
export const skillsFactValue = (shown: number, total: number): string =>
  shown === total ? `${total}` : ofTotal(shown, total);

// The row's hover card and detail pane (#1041).
export const deployedToLine = (count: number): string =>
  count === 0
    ? "Not deployed to any target."
    : `Deployed to ${count} ${count === 1 ? "target" : "targets"}.`;
export const moreTargetsLine = (more: number): string => `And ${more} more.`;
export const SOME_TARGETS_NOT_READ = "Some targets couldn't be read.";

// The skill detail pane's state sentence: the Status reading and its next step
// (#1435).
const ofTargets = (count: number, total: number) =>
  `${ofTotal(count, total)} ${total === 1 ? "target" : "targets"}`;

// The skill detail pane's facts (#1065, #1435).
export const STATUS_FACT = "Status";
export const BEHIND_FACT = "Behind";

export function skillStateLine(state: SkillState): Copy {
  switch (state.kind) {
    case "local-edits":
      return `${ofTargets(state.count, state.total)} ${state.count === 1 ? "has" : "have"} local edits. Select ${IMPORT_LOCAL_EDITS} on Deploy-state to keep them.`;
    case "edits-in-harness":
      return copyChipText("edits-in-harness").hint;
    case "behind": {
      const subject = `${ofTargets(state.count, state.total)} ${state.count === 1 ? "follows" : "follow"}`;
      const lag =
        state.from === null
          ? phrase`${subject} an older release.`
          : phrase`${subject} ${machine(state.from)}.`;
      if (!state.updatable) return lag;
      const them = state.count === 1 ? "it" : "them";
      return state.to === null
        ? phrase`${lag} Select ${UPDATE_TARGET} to move ${them} to the latest release.`
        : phrase`${lag} Select ${UPDATE_TARGET} to move ${them} to ${machine(state.to)}.`;
    }
    case "unknown":
      return `Some targets couldn't be checked. Select ${rereadLabel("Skills")} to try again.`;
    case "up-to-date":
      return "No newer release changes this skill.";
  }
}
export const NOT_DEPLOYED_ANYWHERE =
  "Not deployed to any target. Deploy it to a repository or to Global.";

// A target row's ⋮ in the pane, and the foot's removal (#1065). The count is
// the targets the removal covers: global is one, whatever its tools (#1436).
export const REMOVE_FROM_TARGET = "Remove from target";
export const removeFromAllLabel = (count: number): string =>
  `Remove from all ${count} targets`;
export const NO_TARGET_REMOVABLE = "No target can be removed.";
