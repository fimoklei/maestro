import type { GitHubPage, HarnessRelease } from "@maestro/core";

/** The connected Harness's facts band 2 states. */
export type HarnessFacts = {
  origin: string;
  github?: GitHubPage;
  latestRelease: HarnessRelease;
};
