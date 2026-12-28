import type { ExecFileSyncOptionsWithStringEncoding } from "node:child_process";

export function findAgentBrowser(options: {
  platform: string;
  path: string | undefined;
  isFile: (path: string) => boolean;
}): string | null;

export function runAgentBrowser(
  args: string[],
  options: ExecFileSyncOptionsWithStringEncoding,
): string;
