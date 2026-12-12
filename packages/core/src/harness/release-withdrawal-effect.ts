import type { HarnessChange } from "./harness-stages";

export type ReleaseWithdrawalEffect =
  | "takes-out"
  | "reverts"
  | "brings-back"
  | "renames-back";

export type NameWithdrawalEffect = Exclude<
  ReleaseWithdrawalEffect,
  "renames-back"
>;

const MOVED_CHANGE = {
  "takes-out": "addition",
  reverts: "edit",
  "brings-back": "deletion",
  "renames-back": "rename",
} as const satisfies Record<ReleaseWithdrawalEffect, HarnessChange>;

export const movedChangeOf = (effect: ReleaseWithdrawalEffect): HarnessChange =>
  MOVED_CHANGE[effect];

export type ReleaseHeld = { latest: string | null; next: string | null };

const effectOfName = ({
  latest,
  next,
}: ReleaseHeld): NameWithdrawalEffect | null => {
  if (latest === next) {
    return null;
  }
  if (latest === null) {
    return "takes-out";
  }
  return next === null ? "brings-back" : "reverts";
};

export function releaseWithdrawalEffect(
  held: readonly ReleaseHeld[],
): ReleaseWithdrawalEffect | null {
  const [only, old, ...rest] = held;
  if (only === undefined || rest.length > 0) {
    return null;
  }
  if (old === undefined) {
    return effectOfName(only);
  }
  return effectOfName(only) === "takes-out" &&
    effectOfName(old) === "brings-back"
    ? "renames-back"
    : null;
}
