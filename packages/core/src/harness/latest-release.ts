import type {
  HarnessFacts,
  HarnessFetchOutcome,
  HarnessFreshness,
  HarnessFreshnessPort,
  HarnessGitPort,
  HarnessTag,
} from "./read-harness-state";
import { highestReleaseTag } from "./release-tag";

export type LatestRelease =
  | { known: false }
  | { known: true; tags: HarnessTag[]; tag: HarnessTag | null };

export const latestReleaseOf = (
  tags: HarnessTag[] | null,
  refsConfirmed: boolean,
): LatestRelease =>
  !refsConfirmed || tags === null
    ? { known: false }
    : { known: true, tags, tag: highestReleaseTag(tags) };

export type ReadLatestRelease = (root: string) => Promise<LatestRelease>;

export const latestReleaseInClone = (deps: {
  git: Pick<HarnessGitPort, "readTags" | "wasFetched">;
  fetchHarness: (root: string) => Promise<HarnessFetchOutcome>;
}): ReadLatestRelease => {
  const inClone = async (root: string) => {
    const tags = await deps.git.readTags(root);
    const refsConfirmed =
      tags !== null &&
      (highestReleaseTag(tags) !== null || (await deps.git.wasFetched(root)));
    return {
      readable: tags !== null,
      latest: latestReleaseOf(tags, refsConfirmed),
    };
  };
  return async (root) => {
    const { readable, latest } = await inClone(root);
    if (latest.known || !readable) {
      return latest;
    }
    await deps.fetchHarness(root).catch(() => null);
    return (await inClone(root)).latest;
  };
};

export const readLatestRelease = async (
  git: Pick<HarnessGitPort, "readFacts">,
  freshnessPort: Pick<HarnessFreshnessPort, "read">,
  root: string,
): Promise<{
  facts: HarnessFacts;
  freshness: HarnessFreshness;
  latest: LatestRelease;
}> => {
  const facts = await git.readFacts(root);
  const freshness = await freshnessPort.read(root);
  return {
    facts,
    freshness,
    latest: latestReleaseOf(facts.tags, freshness.lastFetchedAt !== null),
  };
};
