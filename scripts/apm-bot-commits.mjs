import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { z } from "zod";

import { shaped } from "./lib/shape.mjs";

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

const Person = z.object({ email: z.string().nullish() }).nullish();

const PullCommit = z.object({
  sha: z.string(),
  commit: z.object({
    author: Person,
    committer: Person,
    verification: z
      .object({ verified: z.boolean(), reason: z.string() })
      .nullish(),
  }),
  committer: z.object({ login: z.string() }).nullish(),
});

export const pullCommits = (pages) =>
  shaped(z.array(z.array(PullCommit)), pages, "commit").flat();

const LISTED_COMMITS_CAP = 250;

export function incompleteList(expected, commits) {
  if (!z.int().safeParse(expected).success)
    return "the pull request's commit count is not a whole number";
  if (expected >= LISTED_COMMITS_CAP)
    return `the pull request counts ${expected} commits, more than the endpoint lists`;
  if (commits.length !== expected)
    return `the pull request counts ${expected} commits, the list holds ${commits.length}`;
  return null;
}

const inScope = (paths, file) =>
  paths.some((path) =>
    path.endsWith("/") ? file.startsWith(path) : file === path,
  );

const README = "README.md";

export function strayCommits(scopes, commits, filesOf, movesOnlyRange) {
  return commits
    .map((commit) => ({
      sha: commit.sha,
      claimed: scopes.filter(({ email }) => claimsBot([lower(email)], commit)),
    }))
    .filter(({ claimed }) => claimed.length > 0)
    .filter(({ sha, claimed }) =>
      filesOf(sha).some(
        (file) =>
          !claimed.every(
            ({ paths, readmeRange }) =>
              inScope(paths, file) ||
              (readmeRange && file === README && movesOnlyRange(sha)),
          ),
      ),
    )
    .map(({ sha }) => sha);
}

const COMMIT_FILES_CAP = 3000;

const NamedFile = z
  .object({
    filename: z.string(),
    previous_filename: z.string().optional(),
    status: z.unknown().optional(),
    patch: z.string().optional(),
  })
  .refine(
    (file) => file.previous_filename !== undefined || file.status !== "renamed",
  );

const FilesPages = z.array(z.object({ files: z.array(NamedFile) }));

export function commitFiles(pages) {
  const files = shaped(FilesPages, pages, "commit").flatMap((page) =>
    page.files.flatMap((f) =>
      f.previous_filename === undefined
        ? [f.filename]
        : [f.filename, f.previous_filename],
    ),
  );
  if (files.length >= COMMIT_FILES_CAP)
    throw new Error(
      `the commit lists ${files.length} files, more than the endpoint returns`,
    );
  return files;
}

const CEILING = /\b(APM \d+\.\d+\.\d+ to )\d+\.\d+\.\d+\./;

const withoutCeiling = (line) =>
  CEILING.test(line) ? line.replace(CEILING, "$1") : null;

export function movesOnlyReadmeRange(pages) {
  const touching = shaped(FilesPages, pages, "commit")
    .flatMap((page) => page.files)
    .filter((file) => file.filename === README);
  const [file] = touching;
  if (
    touching.length !== 1 ||
    file.status !== "modified" ||
    file.previous_filename !== undefined ||
    file.patch === undefined
  )
    return false;
  const changed = file.patch.split("\n").filter((line) => !/^[ @]/.test(line));
  const [before = "", after = ""] = changed;
  if (changed.length !== 2 || before[0] !== "-" || after[0] !== "+")
    return false;
  const kept = withoutCeiling(before.slice(1));
  return kept !== null && kept === withoutCeiling(after.slice(1));
}

const FIXTURES = "tests/fixtures/";
const APM_RANGE = "apm-range.json";

const ghJson = (args) =>
  JSON.parse(execFileSync("gh", ["api", ...args], { encoding: "utf8" }));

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
  const scopes = [
    ...renovate.gitIgnoredAuthors.map((email) => ({
      email,
      paths: [FIXTURES],
      readmeRange: false,
    })),
    { email: RENOVATE, paths: [APM_RANGE], readmeRange: true },
  ];
  const commits = pullCommits(
    ghJson([
      "--paginate",
      "--slurp",
      `repos/${repo}/pulls/${pull}/commits?per_page=100`,
    ]),
  );
  const incomplete = incompleteList(
    ghJson([`repos/${repo}/pulls/${pull}`]).commits,
    commits,
  );
  if (incomplete !== null) {
    console.log(`cannot read every commit: ${incomplete}`);
    process.exit(1);
  }
  const forged = forgedCommits(
    scopes.map(({ email }) => email),
    commits,
  );
  for (const sha of forged)
    console.log(`not signed by GitHub, yet claims a bot's email: ${sha}`);
  const pagesOf = (sha) =>
    ghJson([
      "--paginate",
      "--slurp",
      `repos/${repo}/commits/${sha}?per_page=100`,
    ]);
  const stray = strayCommits(
    scopes,
    commits,
    (sha) => commitFiles(pagesOf(sha)),
    (sha) => movesOnlyReadmeRange(pagesOf(sha)),
  );
  for (const sha of stray)
    console.log(
      `claims a bot's email, yet changes files outside its paths: ${sha}`,
    );
  if (forged.length > 0 || stray.length > 0) process.exit(1);
  console.log("every bot commit is signed by GitHub and stays in its paths");
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  main();
}
