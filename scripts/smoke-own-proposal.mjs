import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import {
  FIXTURE_AUTHOR_EMAIL,
  pushAdditionBranch,
} from "./fixture-harness.mjs";
import { ghPullsPath } from "./smoke-gh.mjs";

export const OWN_PROPOSAL_SCENARIO = "harness-own-proposal";
export const OWN_PROPOSAL_SUMMARY =
  "Your own proposal of a new skill, pr-description, pushed with no pull request, so the Harness offers Withdraw proposal.";

const SKILL = "pr-description";
const SKILL_TEXT = `---
name: ${SKILL}
description: Draft a pull request description from a diff.
---

# ${SKILL}

Say what changed and why, then how it was tested.
`;

export function seedOwnProposalBranch({ work, bare, clone }) {
  pushAdditionBranch({
    workDir: work,
    bareDir: bare,
    skill: SKILL,
    text: SKILL_TEXT,
  });
  execFileSync("git", [
    "-C",
    clone,
    "config",
    "user.email",
    FIXTURE_AUTHOR_EMAIL,
  ]);
  const copy = join(clone, ".apm", "skills", SKILL);
  mkdirSync(copy, { recursive: true });
  writeFileSync(join(copy, "SKILL.md"), SKILL_TEXT);
}

const EXPECTED = `${SKILL} expected your own new skill with no pull request under Pending review`;

const shownRow = (row) =>
  row === undefined
    ? "none"
    : `"${row.status}" "${row.change}" on a branch you ${row.ownsBranch ? "own" : "do not own"}`;

export function ownProposalMismatch({ stages }) {
  const review = stages.review;
  if (review.outcome !== "read")
    return `scenario "${OWN_PROPOSAL_SCENARIO}": ${EXPECTED}, got a stage read as "${review.outcome}"`;
  const row = review.rows.find(
    (candidate) => candidate.type === "skill" && candidate.name === SKILL,
  );
  if (
    row?.status === "pull-request-missing" &&
    row.change === "addition" &&
    row.ownsBranch === true
  )
    return null;
  return `scenario "${OWN_PROPOSAL_SCENARIO}": ${EXPECTED}, got ${shownRow(row)}`;
}

export const OWN_PROPOSAL = {
  name: OWN_PROPOSAL_SCENARIO,
  summary: OWN_PROPOSAL_SUMMARY,
  seed: seedOwnProposal,
};

export async function seedOwnProposal(api, paths) {
  seedOwnProposalBranch(paths);
  const pulls = ghPullsPath(paths.sandboxDir);
  if (!existsSync(pulls)) writeFileSync(pulls, "[]");
  return ownProposalMismatch(await api.post("/api/harness/refresh", {}));
}
