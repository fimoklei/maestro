import type { DeployedPrimitive } from "@maestro/core";
import {
  type KindOn,
  readingsOn,
  withUnknown,
} from "@maestro/core/reading-order";
import type { DriftStatus } from "../drift/drift-view-model";
import {
  BEHIND,
  driftKind,
  NO_LONGER_RELEASED,
  targetReading,
  UNKNOWN,
  UNVERIFIED,
  UP_TO_DATE,
} from "../inventory/skill-status";
import { WARNING_GLYPH } from "../ui/status-family";
import { reading, type StatusReading } from "../ui/status-reading";
import {
  NO_LONGER_RELEASED_HINT,
  TIMED_OUT_HINT,
  UNREACHED_HINT,
} from "./deploy-state-copy";
import { copyChipText } from "./release-head-copy";
import { EDITS_IN_HARNESS, LOCAL_EDITS, NOT_UPDATED } from "./target-status";

type SkillKind = KindOn<"skill"> | "unknown";

export type SkillMark = StatusReading & {
  kind: SkillKind | "unfinished";
  hint?: string;
};

const HAND_MADE_FOLDER = reading(
  "Hand-made skill folder",
  "attention",
  WARNING_GLYPH,
);

const SKILL_ORDER = withUnknown(readingsOn("skill"), "unverified");

const marked = (kind: SkillKind, shown: StatusReading): SkillMark => ({
  ...shown,
  kind,
});

export const SKILL_MARKS = {
  "local-edits": marked("local-edits", LOCAL_EDITS),
  missing: marked("missing", reading("Missing", "attention", WARNING_GLYPH)),
  "not-updated": marked("not-updated", NOT_UPDATED),
  "hand-made-folder": marked("hand-made-folder", HAND_MADE_FOLDER),
  unverified: marked("unverified", UNVERIFIED),
  unknown: marked("unknown", UNKNOWN),
  "no-longer-released": marked("no-longer-released", NO_LONGER_RELEASED),
  "edits-in-harness": marked("edits-in-harness", EDITS_IN_HARNESS),
  behind: marked("behind", BEHIND),
  "up-to-date": marked("up-to-date", UP_TO_DATE),
} satisfies Record<SkillKind, SkillMark>;

export const SKILL_MARK_WORDS = SKILL_ORDER.map(
  (kind) => SKILL_MARKS[kind].word,
);

const rankOf = (kind: SkillKind | null) =>
  kind === null ? SKILL_ORDER.length : SKILL_ORDER.indexOf(kind);

export function skillMarkRank(mark: SkillMark | null): number {
  if (mark === null) return SKILL_ORDER.length;
  return mark.kind === "unfinished" ? -1 : SKILL_ORDER.indexOf(mark.kind);
}

const DRIFT_HINTS: Partial<Record<DriftStatus, string>> = {
  "no-longer-released": NO_LONGER_RELEASED_HINT,
  unverified: UNREACHED_HINT,
  "timed-out": TIMED_OUT_HINT,
};

export function skillMark(
  copy: DeployedPrimitive["copy"],
  drift: DriftStatus,
): SkillMark | null {
  const kind = driftKind(drift);
  if (copy !== undefined && rankOf(copy) <= rankOf(kind)) {
    return { ...SKILL_MARKS[copy], hint: copyChipText(copy).hint };
  }
  const shown = targetReading(drift);
  const mark = kind === null || shown === null ? null : marked(kind, shown);
  const hint = DRIFT_HINTS[drift];
  return mark === null ? null : hint === undefined ? mark : { ...mark, hint };
}
