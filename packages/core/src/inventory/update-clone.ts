import { gitOptions, NO_HOOKS } from "../git/non-interactive";
import { runGitProcess, runGitText } from "../git/run-git-text";
import {
  type CloneFailure,
  classifyCloneFailure,
} from "./classify-clone-failure";
import { STALLED_CLONE_TIMEOUT_MS } from "./clone-repository";
import { committedManifest } from "./committed-manifest";
import { REMOTE_BRANCHES, setRemoteDefaultBranch } from "./default-branch";
import { HARNESS_MANIFEST } from "./harness-layout";
import { probeHead } from "./head-commit";

export type CloneUpdate =
  | "no-commits"
  | "no-harness"
  | "harness"
  | "differs"
  | "no-default-branch"
  | CloneFailure;

const HEAD_LINE = /^ref: refs\/heads\/(.+)\tHEAD$/m;

export const updateClone = async (root: string): Promise<CloneUpdate> => {
  const listing = await runGitProcess(root, [
    "ls-remote",
    "--symref",
    "origin",
    "HEAD",
    "refs/heads/*",
  ]);
  if (!listing.ok) {
    return classifyCloneFailure(listing.stderr);
  }
  if (listing.stdout.trim() === "") {
    return "no-commits";
  }
  const branch = HEAD_LINE.exec(listing.stdout)?.[1];
  if (branch === undefined) {
    return "no-default-branch";
  }

  const tip = await fetchWithoutTracking(root, branch);
  if (!tip.ok) {
    return tip.failure;
  }
  const onGitHub = await committedManifest(root, tip.commit);
  if (onGitHub === "unknown") {
    return "clone-failed";
  }
  if (onGitHub === "present" && (await manifestRemovedByHand(root))) {
    return "differs";
  }
  if (!(await fastForward(root, branch, tip.commit))) {
    return "differs";
  }
  return onGitHub === "present" ? "harness" : "no-harness";
};

const fetchWithoutTracking = async (
  root: string,
  branch: string,
): Promise<
  { ok: true; commit: string } | { ok: false; failure: CloneFailure }
> => {
  const fetched = await runGitProcess(
    root,
    ["fetch", "--no-tags", "--refmap=", "origin", `refs/heads/${branch}`],
    { ...gitOptions(), timeout: STALLED_CLONE_TIMEOUT_MS },
  );
  if (!fetched.ok) {
    return { ok: false, failure: classifyCloneFailure(fetched.stderr) };
  }
  const commit = await runGitText(root, ["rev-parse", "FETCH_HEAD^{commit}"]);
  return commit === null
    ? { ok: false, failure: "clone-failed" }
    : { ok: true, commit };
};

const manifestRemovedByHand = async (root: string): Promise<boolean> =>
  (await runGitText(root, [
    "diff",
    "--name-only",
    "--diff-filter=D",
    "HEAD",
    "--",
    HARNESS_MANIFEST,
  ])) !== null;

const fastForward = async (
  root: string,
  branch: string,
  commit: string,
): Promise<boolean> => {
  const head = await probeHead(root);
  if (head === "unknown") {
    return false;
  }
  const moved =
    head === "commit"
      ? await mergeForward(root, commit)
      : await startBranch(root, branch, commit);
  if (!moved) {
    return false;
  }

  await runGitText(root, [
    "update-ref",
    `${REMOTE_BRANCHES}/${branch}`,
    commit,
  ]);
  await setRemoteDefaultBranch(root, branch);
  if (head === "no-head") {
    await runGitText(root, [
      "branch",
      `--set-upstream-to=${REMOTE_BRANCHES}/${branch}`,
      branch,
    ]);
  }
  return true;
};

const mergeForward = async (root: string, commit: string): Promise<boolean> => {
  const merged = await runGitProcess(root, [
    ...NO_HOOKS,
    "-c",
    "merge.autoStash=false",
    "merge",
    "--ff-only",
    "--no-overwrite-ignore",
    commit,
  ]);
  return merged.ok;
};

const startBranch = async (
  root: string,
  branch: string,
  commit: string,
): Promise<boolean> => {
  const started = await runGitProcess(root, [
    ...NO_HOOKS,
    "checkout",
    "--no-overwrite-ignore",
    "-b",
    branch,
    commit,
  ]);
  return started.ok;
};
