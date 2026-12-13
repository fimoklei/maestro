const REPLACE_EFFECTS = ["deleted", "replaced", "put-back"] as const;

export type ReplaceEffect = (typeof REPLACE_EFFECTS)[number];

export const WITHDRAW_EFFECTS = [...REPLACE_EFFECTS, "unchanged"] as const;

export type WithdrawEffect = (typeof WITHDRAW_EFFECTS)[number];

export const replaceEffect = ({
  nextRelease,
  clone,
}: {
  nextRelease: boolean;
  clone: boolean;
}): ReplaceEffect | null => {
  if (nextRelease) {
    return clone ? "replaced" : "put-back";
  }
  return clone ? "deleted" : null;
};
