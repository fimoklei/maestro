export type ThreeWay = {
  base: string | null;
  shared: string | null;
  working: string | null;
};

export const isOwnChange = ({ base, shared, working }: ThreeWay): boolean =>
  working !== shared && working !== base;

export const isSharedChange = ({
  base,
  shared,
}: Pick<ThreeWay, "base" | "shared">): boolean => shared !== base;
