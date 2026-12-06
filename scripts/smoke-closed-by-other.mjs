import { rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { OWNER_REPO, pushDeletionBranch } from "./fixture-harness.mjs";
import { ghPullsPath } from "./smoke-gh.mjs";

export const CLOSED_BY_OTHER_SCENARIO = "harness-closed-by-other";
export const CLOSED_BY_OTHER_SUMMARY =
  "Another contributor's closed pull request that deleted commit-message, which your clone deletes too.";

const SKILL = "commit-message";
const AUTHOR = "mira";
const NUMBER = 45;

export function closedRequests({ ownerRepo, headOid }) {
  const [owner, repo] = ownerRepo.split("/");
  return [
    {
      author: { id: "U_mira", is_bot: false, login: AUTHOR, name: "Mira" },
      baseRefName: "main",
      headRefName: `maestro/${SKILL}`,
      headRefOid: headOid,
      headRepository: { id: "R_fixture", name: repo, nameWithOwner: "" },
      headRepositoryOwner: { id: "U_owner", login: owner },
      isDraft: false,
      mergedAt: null,
      number: NUMBER,
      reviewDecision: "",
      reviewRequests: [],
      state: "CLOSED",
      title: `Delete skill: ${SKILL}`,
      url: `https://github.com/${ownerRepo}/pull/${NUMBER}`,
    },
  ];
}

const EXPECTED = `${SKILL} expected another contributor's closed deletion under Pending review`;

export function closedByOtherMismatch({ stages }) {
  const review = stages.review;
  if (review.outcome !== "read")
    return `scenario "${CLOSED_BY_OTHER_SCENARIO}": ${EXPECTED}, got a stage read as "${review.outcome}"`;
  const row = review.rows.find(
    (candidate) => candidate.type === "skill" && candidate.name === SKILL,
  );
  if (row === undefined)
    return `scenario "${CLOSED_BY_OTHER_SCENARIO}": ${EXPECTED}, got none`;
  const byOther = row.requests?.[0]?.byOther === true;
  if (row.status === "proposal-closed" && row.change === "deletion" && byOther)
    return null;
  return `scenario "${CLOSED_BY_OTHER_SCENARIO}": ${EXPECTED}, got "${row.status}" "${row.change}" by ${byOther ? "another contributor" : "the viewer"}`;
}

export async function seedClosedByOther(api, paths) {
  const headOid = pushDeletionBranch({
    workDir: paths.work,
    bareDir: paths.bare,
    skill: SKILL,
  });
  rmSync(join(paths.clone, ".apm", "skills", SKILL), { recursive: true });
  writeFileSync(
    ghPullsPath(paths.sandboxDir),
    JSON.stringify(closedRequests({ ownerRepo: OWNER_REPO, headOid })),
  );
  return closedByOtherMismatch(await api.post("/api/harness/refresh", {}));
}
