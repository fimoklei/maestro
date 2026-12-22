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
// What Create a release would publish now: the author's word for the default
// branch, which only repair notices name (#1731).
export const NEXT_RELEASE = "the next release";
// The read age's clock, named for assistive technology: "Read 4 min ago".
export const READ_AGE_NAME = "Read";
