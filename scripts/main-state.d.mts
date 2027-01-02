type SystemState = {
  state: "works" | "broken" | "unknown";
  judged: string | null;
  failing: string[];
  namesLeftOut: boolean;
  suspects: number[] | null;
  untested: number[];
  underway: boolean;
  restart: number | null;
};

export const WORKFLOWS: Record<"windows" | "macos", string>;

export type MainState = Record<"windows" | "macos", SystemState>;

export function mainState(
  read: (path: string) => Promise<unknown>,
): Promise<MainState>;

export function textAndExitCode(
  state: MainState,
  options?: { forMerge?: boolean },
): {
  text: string;
  exitCode: 0 | 1;
};
