import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const RENOVATE = "29139614+renovate[bot]@users.noreply.github.com";
const GITHUB_SIGNER = "noreply@github.com";

const lower = (email) => (email ?? "").toLowerCase();

const claimsBot = (bots, { commit }) =>
  [commit.author?.email, commit.committer?.email].some((email) =>
    bots.includes(lower(email)),
  );

const signedByGitHub = ({ commit, committer }) =>
  commit.verification?.verified === true &&
  commit.verification.reason === "valid" &&
  lower(commit.committer?.email) === GITHUB_SIGNER &&
  committer?.login === "web-flow";

export function forgedCommits(botEmails, commits) {
  const bots = botEmails.map(lower);
  return commits
    .filter((commit) => claimsBot(bots, commit) && !signedByGitHub(commit))
    .map(({ sha }) => sha);
}

function main() {
  const [repo, pull] = process.argv.slice(2);
  if (!repo || !pull) {
    console.error("usage: apm-bot-commits.mjs <owner/repo> <pull-number>");
    process.exit(2);
  }
  const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), "..");
  const renovate = JSON.parse(
    readFileSync(join(repoRoot, "renovate.json"), "utf8"),
  );
  const pages = JSON.parse(
    execFileSync(
      "gh",
      [
        "api",
        "--paginate",
        "--slurp",
        `repos/${repo}/pulls/${pull}/commits?per_page=100`,
      ],
      { encoding: "utf8" },
    ),
  );
  const forged = forgedCommits(
    [...renovate.gitIgnoredAuthors, RENOVATE],
    pages.flat(),
  );
  for (const sha of forged)
    console.log(`not signed by GitHub, yet claims a bot's email: ${sha}`);
  if (forged.length > 0) process.exit(1);
  console.log("every bot commit is signed by GitHub");
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  main();
}
