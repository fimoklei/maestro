import type { GitHubPage } from "@maestro/core";

/** The connected Harness's facts band 2 states. */
export type HarnessFacts = {
  origin: string;
  github?: GitHubPage;
  /** Null where the Harness has no release. */
  latestRelease: string | null;
};
