import { runGit } from "../git/run-git-text";
import { REMOTE_BRANCHES, resolveDefaultBranch } from "./default-branch";
import { HARNESS_MANIFEST } from "./harness-layout";

const REGULAR_FILE = /^100\d{3} blob /;

export type CommittedManifest = "present" | "absent" | "unknown";

export const committedManifest = async (
  root: string,
  commit: string,
): Promise<CommittedManifest> => {
  const entry = await runGit(root, ["ls-tree", commit, "--", HARNESS_MANIFEST]);
  if (!entry.ok) {
    return "unknown";
  }
  return REGULAR_FILE.test(entry.stdout) ? "present" : "absent";
};

export const lastKnownGitHubManifest = async (
  root: string,
): Promise<CommittedManifest> => {
  const branch = await resolveDefaultBranch(root);
  return branch === null
    ? "absent"
    : committedManifest(root, `${REMOTE_BRANCHES}/${branch}`);
};
