import { type LatestRelease, latestReleaseOf } from "./latest-release";
import type { HarnessTag } from "./read-harness-state";

export const releaseAmong = (tags: HarnessTag[] | null): LatestRelease =>
  latestReleaseOf(tags, true);
