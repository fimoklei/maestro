export type ReleaseWithdrawalEffect =
  | "takes-out"
  | "reverts"
  | "brings-back"
  | "renames-back";

export type ReleaseHeld = { latest: string | null; next: string | null };

type NameEffect = Exclude<ReleaseWithdrawalEffect, "renames-back">;

const effectOfName = ({ latest, next }: ReleaseHeld): NameEffect | null => {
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
