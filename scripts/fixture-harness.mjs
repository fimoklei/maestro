// The made-up Harness the smoke scenarios deploy from, built from committed
// release trees so every run yields the same commit ids.
import { execFileSync } from "node:child_process";
import {
  appendFileSync,
  cpSync,
  mkdirSync,
  readdirSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { dirname, join } from "node:path";
import { pathToFileURL } from "node:url";
import { appendGitConfig, NO_BACKGROUND_GIT } from "./lib/git-config-env.mjs";

// A real, public and empty GitHub repository: apm's install pre-flight only
// asks the API whether it exists, and a failed redirect finds no tags there.
export const OWNER_REPO = "fimoklei/maestro-fixture-harness";
export const FIXTURE_ORIGIN = `https://github.com/${OWNER_REPO}.git`;
/** The package apm installs it as. */
export const FIXTURE_PACKAGE = `github.com/${OWNER_REPO}`;
const FIXTURE_URL_FORMS = [
  `https://github.com/${OWNER_REPO}`,
  `git@github.com:${OWNER_REPO}`,
];

export const FIXTURE_RELEASES = ["v1.0.0", "v1.1.0", "v2.0.0"];

export const FIXTURE_AUTHOR_EMAIL = "fixture@maestro.invalid";

export const releasesUpTo = (release) =>
  FIXTURE_RELEASES.slice(0, FIXTURE_RELEASES.indexOf(release) + 1);

const GIT_NULL_DEVICE = "/dev/null";

// The operator's own git config (signing, hooks, default branch) must not
// reach the fixture, or its commit ids would differ per machine.
const FIXED_GIT_ENV = {
  GIT_CONFIG_GLOBAL: GIT_NULL_DEVICE,
  GIT_CONFIG_NOSYSTEM: "1",
  GIT_AUTHOR_NAME: "Maestro fixture",
  GIT_AUTHOR_EMAIL: FIXTURE_AUTHOR_EMAIL,
  GIT_AUTHOR_DATE: "2026-01-01T00:00:00Z",
  GIT_COMMITTER_NAME: "Maestro fixture",
  GIT_COMMITTER_EMAIL: "fixture@maestro.invalid",
  GIT_COMMITTER_DATE: "2026-01-01T00:00:00Z",
  ...appendGitConfig({}, [
    ...NO_BACKGROUND_GIT,
    ["core.excludesFile", GIT_NULL_DEVICE],
    ["core.attributesFile", GIT_NULL_DEVICE],
  ]),
};

const git = (cwd, args) =>
  execFileSync("git", ["-C", cwd, ...args], {
    encoding: "utf8",
    env: { ...process.env, ...FIXED_GIT_ENV },
    stdio: ["ignore", "pipe", "pipe"],
  }).trim();

/**
 * Where apm and Maestro's own git are sent instead of GitHub: `bareDir`
 * without its `.git`, since git finds `<path>.git` for a local path and the
 * origin's own `.git` suffix lands on the same repository.
 */
export const fixtureRedirectEnv = (bareDir, env) =>
  redirectEnv(bareDir, FIXTURE_URL_FORMS, env);

export function redirectEnv(bareDir, addresses, env) {
  const folder = bareDir.replace(/\.git$/, "");
  const target = /^[A-Za-z]:/.test(folder)
    ? pathToFileURL(folder, { windows: true }).href
    : folder;
  return appendGitConfig(
    env,
    addresses.map((form) => [`url.${target}.insteadOf`, form]),
  );
}

/**
 * Commits each release tree in `fixtureDir` over the last and tags it; returns
 * each release's commit id.
 */
export function buildFixtureHarness({ fixtureDir, workDir }) {
  rmSync(workDir, { recursive: true, force: true });
  execFileSync("git", ["init", "-q", "-b", "main", workDir], {
    env: { ...process.env, ...FIXED_GIT_ENV },
  });
  const commits = {};
  for (const release of FIXTURE_RELEASES) {
    for (const entry of readdirSync(workDir)) {
      if (entry !== ".git")
        rmSync(join(workDir, entry), { recursive: true, force: true });
    }
    cpSync(join(fixtureDir, release), workDir, { recursive: true });
    git(workDir, ["add", "-A"]);
    git(workDir, ["commit", "-q", "-m", `Release ${release}`]);
    git(workDir, ["tag", release]);
    commits[release] = git(workDir, ["rev-parse", "HEAD"]);
  }
  return commits;
}

export function addToLatestRelease({ workDir, files }) {
  const latest = FIXTURE_RELEASES.at(-1);
  for (const [path, text] of Object.entries(files)) {
    mkdirSync(dirname(join(workDir, path)), { recursive: true });
    writeFileSync(join(workDir, path), text);
  }
  git(workDir, ["add", "-A"]);
  git(workDir, ["commit", "-q", "--amend", "--no-edit"]);
  git(workDir, ["tag", "-f", latest]);
  return git(workDir, ["rev-parse", "HEAD"]);
}

/** Makes `bareDir` hold every release up to `release`, with main at it. */
export function publishFixtureRelease({ workDir, bareDir, release }) {
  const upTo = releasesUpTo(release);
  if (upTo.length === 0) throw new Error(`no fixture release ${release}`);
  rmSync(bareDir, { recursive: true, force: true });
  execFileSync("git", ["init", "-q", "--bare", "-b", "main", bareDir], {
    env: { ...process.env, ...FIXED_GIT_ENV },
  });
  for (const [key, value] of NO_BACKGROUND_GIT)
    git(bareDir, ["config", key, value]);
  git(workDir, [
    "push",
    "-q",
    "--force",
    bareDir,
    `${release}:refs/heads/main`,
    ...upTo.map((tag) => `refs/tags/${tag}:refs/tags/${tag}`),
  ]);
}

/**
 * Commits one edit to `skill` on top of the last release and pushes it to
 * `bareDir`'s main, untagged, so the Harness has work to release.
 */
export function pushUnreleasedChange({ workDir, bareDir, skill }) {
  appendFileSync(
    join(workDir, ".apm", "skills", skill, "SKILL.md"),
    "\nAn edit merged after the last release.\n",
  );
  git(workDir, ["commit", "-q", "-am", `Edit ${skill} after the last release`]);
  git(workDir, ["push", "-q", bareDir, "HEAD:refs/heads/main"]);
}

export function pushDeletionBranch({ workDir, bareDir, skill }) {
  git(workDir, ["checkout", "-q", "-b", `maestro/${skill}`, "main"]);
  git(workDir, ["rm", "-r", "-q", join(".apm", "skills", skill)]);
  git(workDir, ["commit", "-q", "-m", `Delete ${skill}`]);
  const head = git(workDir, ["rev-parse", "HEAD"]);
  git(workDir, ["push", "-q", bareDir, `HEAD:refs/heads/maestro/${skill}`]);
  git(workDir, ["checkout", "-q", "main"]);
  return head;
}

export function pushAdditionBranch({ workDir, bareDir, skill, text }) {
  const path = join(".apm", "skills", skill, "SKILL.md");
  git(workDir, ["checkout", "-q", "-b", `maestro/${skill}`, "main"]);
  mkdirSync(dirname(join(workDir, path)), { recursive: true });
  writeFileSync(join(workDir, path), text);
  git(workDir, ["add", path]);
  git(workDir, ["commit", "-q", "-m", `Add ${skill}`]);
  git(workDir, ["push", "-q", bareDir, `HEAD:refs/heads/maestro/${skill}`]);
  git(workDir, ["checkout", "-q", "main"]);
}

export function cloneFixtureHarness({ bareDir, cloneDir }) {
  execFileSync("git", ["clone", "-q", bareDir, cloneDir]);
  git(cloneDir, ["remote", "set-url", "origin", FIXTURE_ORIGIN]);
}

export function pullClone(cloneDir) {
  try {
    execFileSync("git", ["-C", cloneDir, "merge", "-q", "--ff-only", "@{u}"]);
  } catch {}
}
