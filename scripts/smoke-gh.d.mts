/** The line to print when `args` would write to GitHub, else null. */
export function ghWriteRefusal(args: string[]): string | null;

export function ghPullsPath(sandboxDir: string): string;

export function cannedPullList(
  args: string[],
  pullsFile: string | undefined,
): string | null;
