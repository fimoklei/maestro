import { normalizeCommandOutput } from "../normalize-command-output";
import type { ProcessOutcome } from "../process/run-process";
import { runGitProcess } from "./run-git-text";

export type CommitIdentity = "set" | "missing";

const IDENTITY_REFUSALS = [
  "no email was given and auto-detection is disabled",
  "unable to auto-detect email address",
  "no name was given and auto-detection is disabled",
  "unable to auto-detect name",
  "empty ident name",
  "name consists only of disallowed characters",
];

const refusesIdentity = (outcome: ProcessOutcome): boolean => {
  if (outcome.ok || outcome.failure !== "failed") {
    return false;
  }
  const stderr = normalizeCommandOutput(outcome.stderr);
  return IDENTITY_REFUSALS.some((refusal) => stderr.includes(refusal));
};

export async function readCommitIdentity(
  root: string,
): Promise<CommitIdentity> {
  const answers = await Promise.all(
    ["GIT_AUTHOR_IDENT", "GIT_COMMITTER_IDENT"].map((ident) =>
      runGitProcess(root, ["var", ident]),
    ),
  );
  return answers.some(refusesIdentity) ? "missing" : "set";
}
