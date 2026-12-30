import type {
  HarnessFacts,
  HarnessFetchOutcome,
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

const latestIn = async (
  git: Pick<HarnessGitPort, "wasFetched">,
  root: string,
  tags: HarnessTag[] | null,
): Promise<LatestRelease> =>
  latestReleaseOf(
    tags,
    tags !== null &&
      (highestReleaseTag(tags) !== null || (await git.wasFetched(root))),
  );

export const latestReleaseInClone =
  (deps: {
    git: Pick<HarnessGitPort, "readTags" | "wasFetched">;
    fetchHarness: (root: string) => Promise<HarnessFetchOutcome>;
  }): ReadLatestRelease =>
  async (root) => {
    const tags = await deps.git.readTags(root);
    const latest = await latestIn(deps.git, root, tags);
    if (latest.known || tags === null) {
      return latest;
    }
    await deps.fetchHarness(root).catch(() => null);
    return latestIn(deps.git, root, await deps.git.readTags(root));
  };

export const readLatestRelease = async (
  git: Pick<HarnessGitPort, "readFacts" | "wasFetched">,
  root: string,
): Promise<{ facts: HarnessFacts; latest: LatestRelease }> => {
  const facts = await git.readFacts(root);
  return { facts, latest: await latestIn(git, root, facts.tags) };
};
