import {
  OTHER_SKILLS_EDITED,
  OTHER_SKILLS_EDITED_STEP,
  PINNED_EDITS_STEP,
} from "./remove-edits-notice-copy";
import { SKILL_MARKS, type SkillMark } from "./skill-mark";

export type RemovalReading = { word: string; step: string };

const OTHER_SKILLS_HAVE_LOCAL_EDITS: RemovalReading = {
  word: OTHER_SKILLS_EDITED,
  step: OTHER_SKILLS_EDITED_STEP,
};

function ownEditedCopy(mark: SkillMark | null): RemovalReading {
  if (mark?.step !== undefined) {
    return { word: mark.word, step: mark.step };
  }
  const { word, step } = SKILL_MARKS["local-edits"];
  return { word, step };
}

export function editedCopyReading(
  mark: SkillMark | null,
  pinnedPerSkill: boolean,
): RemovalReading {
  const own = ownEditedCopy(mark);
  return pinnedPerSkill ? { word: own.word, step: PINNED_EDITS_STEP } : own;
}

export function removalReading(
  code: string,
  mark: SkillMark | null,
): RemovalReading | null {
  switch (code) {
    case "deployed-diverged-from-lock":
      return editedCopyReading(mark, false);
    case "deployed-diverged-pinned-per-skill":
      return editedCopyReading(mark, true);
    case "kept-diverged-from-lock":
      return OTHER_SKILLS_HAVE_LOCAL_EDITS;
    default:
      return null;
  }
}
