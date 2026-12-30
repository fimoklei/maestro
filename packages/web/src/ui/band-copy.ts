import type { HarnessRelease } from "@maestro/core";

// The Harness facts every screen states, in band 2 and the detail panes.
export const ORIGIN_FACT = "Origin";
/** The Harness as every screen names it: `owner/repo`, without the host. */
export const originName = (origin: string): string =>
  origin.replace(/^[^/]+\//, "");
export const RELEASE_FACT = "Release";
export const LATEST_RELEASE_FACT = "Latest release";
export const BRANCH_FACT = "Branch";
export const ofTotal = (count: number, total: number) => `${count} of ${total}`;
export const UNKNOWN_FACT_VALUE = "Unknown";
export const NOT_RELEASED_YET = "Not released yet";
export const releaseVersion = (
  release: HarnessRelease | null | undefined,
): string | null => (release?.known ? release.version : null);
export const releaseFactValue = (
  release: HarnessRelease | null,
): { value: string; machine: boolean } => {
  if (!release?.known) return { value: UNKNOWN_FACT_VALUE, machine: false };
  return release.version === null
    ? { value: NOT_RELEASED_YET, machine: false }
    : { value: release.version, machine: true };
};
// What Create a release would publish now: the author's word for the default
// branch, which only repair notices name (#1731).
export const NEXT_RELEASE = "the next release";
// The read age's clock, named for assistive technology: "Read 4 min ago".
export const READ_AGE_NAME = "Read";
