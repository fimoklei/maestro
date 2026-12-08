import type {
  DeployedPrimitive,
  RemoveDeployedSkillError,
  RemovePreflightError,
} from "@maestro/core";
import type { EditedKind } from "@maestro/core/reading-order";
import {
  OTHER_SKILLS_EDITED,
  OTHER_SKILLS_EDITED_STEP,
  PINNED_EDITS_STEP,
  RESTORE_RELEASED_FILES_STEP,
} from "./remove-edits-notice-copy";
import { SKILL_MARKS, type SkillMark } from "./skill-mark";

export type LocalEditsCode = Extract<
  RemoveDeployedSkillError | RemovePreflightError,
  | "deployed-diverged-from-lock"
  | "deployed-diverged-pinned-per-skill"
  | "kept-diverged-from-lock"
>;

export type RemovalReading = { word: string; step: string };

const EDITED_ORDER = [
  "local-edits",
  "edits-in-harness",
] as const satisfies readonly EditedKind[];

export const editedCopyMark = (
  copies: readonly DeployedPrimitive["copy"][],
): SkillMark =>
  SKILL_MARKS[
    EDITED_ORDER.find((kind) => copies.includes(kind)) ?? "local-edits"
  ];

export const editedKindOf = (mark: SkillMark | null): EditedKind =>
  EDITED_ORDER.find((kind) => SKILL_MARKS[kind].word === mark?.word) ??
  "local-edits";

const ownCopyWord = (mark: SkillMark | null): string =>
  SKILL_MARKS[editedKindOf(mark)].word;

const READINGS: Record<
  LocalEditsCode,
  (mark: SkillMark | null) => RemovalReading
> = {
  "deployed-diverged-from-lock": (mark) => ({
    word: ownCopyWord(mark),
    step: RESTORE_RELEASED_FILES_STEP,
  }),
  "deployed-diverged-pinned-per-skill": (mark) => ({
    word: ownCopyWord(mark),
    step: PINNED_EDITS_STEP,
  }),
  "kept-diverged-from-lock": () => ({
    word: OTHER_SKILLS_EDITED,
    step: OTHER_SKILLS_EDITED_STEP,
  }),
};

export const isLocalEditsCode = (code: string): code is LocalEditsCode =>
  Object.hasOwn(READINGS, code);

export function removalReading(
  code: LocalEditsCode,
  mark: SkillMark | null,
): RemovalReading {
  return READINGS[code](mark);
}

export function readingOf<Code extends string>(
  code: NoInfer<Code> | LocalEditsCode,
  mark: SkillMark | null,
  reasons: Readonly<Record<Code, string>>,
): { word: string; step: string | null } {
  return isLocalEditsCode(code)
    ? removalReading(code, mark)
    : { word: reasons[code], step: null };
}
