import { lstat, rm } from "node:fs/promises";
import { join } from "../filesystem/path-form";
import { makeTempDir } from "../filesystem/temp-dir";
import { NO_HOOKS } from "../git/non-interactive";
import { runGitProcess, runGitText } from "../git/run-git-text";
import { classifyGitError } from "./classify-git-error";
import { classifyPushFailure } from "./classify-push-failure";
import {
  commitSubjectsOnto,
  type SubjectChange,
} from "./harness-primitive-git";
import {
  type ListSubject,
  type ProposalSubject,
  subjectPath,
  subjectPathspec,
} from "./proposal-subject";
import type {
  DefaultBranchWithdrawal,
  WithdrawalPushOutcome,
} from "./read-harness-state";
import type { ReleasedContentReader } from "./released-content";
import { remoteBranchHolds } from "./remote-branch-holds";

type Content = Pick<ReleasedContentReader, "object">;

const gitWithoutHooks = (root: string, args: string[]) =>
  runGitProcess(root, [...NO_HOOKS, ...args]);

const changesFrom = async (
  root: string,
  content: Content,
  { source, refs }: DefaultBranchWithdrawal,
): Promise<SubjectChange[] | null> => {
  const changes: SubjectChange[] = [];
  for (const subject of refs) {
    if (source === null) {
      changes.push({ subject, object: null });
      continue;
    }
    const read = await content.object(root, source, subject);
    if (read === null) {
      return null;
    }
    changes.push({ subject, object: read.object });
  }
  return changes;
};

export async function withdrawOnDefaultBranch(
  root: string,
  withdrawal: DefaultBranchWithdrawal,
  deps: {
    platform: NodeJS.Platform;
    pushLandsWhereItFetched: () => Promise<boolean>;
    content: Content;
  },
): Promise<WithdrawalPushOutcome> {
  const head = await runGitText(root, ["rev-parse", "HEAD"]);
  if (
    head !== withdrawal.tip &&
    !(await holdsReleasedCopy(root, deps.content, head, withdrawal))
  ) {
    return "clone-not-current";
  }
  if (!(await deps.pushLandsWhereItFetched())) {
    return "push-elsewhere";
  }

  const indexDir = await makeTempDir(
    "maestro-harness-withdraw-",
    deps.platform,
  );
  let commit: string;
  try {
    const changes = await changesFrom(root, deps.content, withdrawal);
    if (changes === null) {
      return "commit-failed";
    }
    commit = await commitSubjectsOnto(root, changes, {
      treeBase: withdrawal.tip,
      parents: [withdrawal.tip],
      indexDir,
      message: withdrawal.message,
    });
  } catch {
    return "commit-failed";
  } finally {
    await rm(indexDir, { recursive: true, force: true });
  }

  const pushed = await push(root, withdrawal, commit);
  if (pushed !== "pushed") {
    return pushed;
  }
  await follow(root, deps.content, withdrawal, commit);
  return "pushed";
}

const push = async (
  root: string,
  { defaultBranch, tip }: DefaultBranchWithdrawal,
  commit: string,
): Promise<WithdrawalPushOutcome> => {
  const branchRef = `refs/heads/${defaultBranch}`;
  const pushed = await gitWithoutHooks(root, [
    "push",
    `--force-with-lease=${branchRef}:${tip}`,
    "origin",
    `${commit}:${branchRef}`,
  ]);
  if (pushed.ok) {
    return "pushed";
  }
  const failure = classifyGitError(pushed, classifyPushFailure);
  if (failure === "stale-tip" || failure === "refused") {
    return failure;
  }
  return (await remoteBranchHolds(root, branchRef, commit, branchRef))
    ? "pushed"
    : failure === "offline"
      ? "offline"
      : "push-failed";
};

// The push is the commit point: a failed step here is reconciled by the next
// fetch, never reported as a failed withdrawal.
const follow = async (
  root: string,
  content: Content,
  { defaultBranch, tip, refs }: DefaultBranchWithdrawal,
  commit: string,
): Promise<void> => {
  const step = async (args: string[]) => (await gitWithoutHooks(root, args)).ok;
  // Compare-and-swap: a HEAD that moved since the check stays where it is.
  if (!(await step(["update-ref", "HEAD", commit, tip]))) {
    return;
  }
  await step(["update-ref", `refs/remotes/origin/${defaultBranch}`, commit]);
  await step(["reset", "-q", commit, "--", ...refs.map(subjectPathspec)]);
  for (const subject of refs) {
    if (subject.type === "categories") {
      await setListBack(root, content, subject, tip, commit);
    }
  }
};

const holdsReleasedCopy = async (
  root: string,
  content: Content,
  head: string | null,
  { source, refs }: DefaultBranchWithdrawal,
): Promise<boolean> => {
  if (head === null) {
    return false;
  }
  for (const subject of refs) {
    const [atHead, released] = await Promise.all([
      objectAt(root, content, head, subject),
      source === null ? null : objectAt(root, content, source, subject),
    ]);
    if (atHead === undefined || released === undefined || atHead !== released) {
      return false;
    }
  }
  return true;
};

const setListBack = async (
  root: string,
  content: Content,
  subject: ListSubject,
  withdrawn: string,
  commit: string,
): Promise<void> => {
  const path = subjectPath(subject);
  const working = await workingBlob(root, path);
  if (working === undefined) {
    return;
  }
  const [before, after] = await Promise.all([
    objectAt(root, content, withdrawn, subject),
    objectAt(root, content, commit, subject),
  ]);
  if (before === undefined || after === undefined || working !== before) {
    return;
  }
  if (after === null) {
    await rm(join(root, path), { force: true });
    return;
  }
  await gitWithoutHooks(root, [
    "checkout",
    "-q",
    commit,
    "--",
    subjectPathspec(subject),
  ]);
};

const objectAt = async (
  root: string,
  content: Content,
  ref: string,
  subject: ProposalSubject,
): Promise<string | null | undefined> => {
  const read = await content.object(root, ref, subject);
  return read === null ? undefined : (read.object?.hash ?? null);
};

const isMissing = (error: unknown): boolean =>
  error instanceof Error && "code" in error && error.code === "ENOENT";

const workingBlob = async (
  root: string,
  path: string,
): Promise<string | null | undefined> => {
  const stat = await lstat(join(root, path)).catch((error: unknown) =>
    isMissing(error) ? null : undefined,
  );
  if (stat === null || stat === undefined) {
    return stat;
  }
  if (!stat.isFile()) {
    return undefined;
  }
  return (await runGitText(root, ["hash-object", "--", path])) ?? undefined;
};
