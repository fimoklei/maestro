import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { dirname, join, matchesGlob, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { z } from "zod";

import { readApmRange } from "./apm-range.mjs";
import { pathsOf } from "./lib/rule-paths.mjs";
import { shaped } from "./lib/shape.mjs";

const APM_RULE = ".claude/rules/apm-driver.md";

export const touchesApm = (paths, patterns) =>
  paths.some((path) => patterns.some((pattern) => matchesGlob(path, pattern)));

const Pull = z.object({
  number: z.int().positive(),
  user: z.object({ login: z.string() }),
  head: z.object({ repo: z.object({ full_name: z.string() }).nullable() }),
});

const PullEvent = z.object({ pull_request: Pull });

const ownPull = (pull, repo) => pull.head.repo?.full_name === repo;

export function scopePull({ eventName, event, pulls, repo }) {
  const asScope = (pull) => ({ number: pull.number, author: pull.user.login });
  if (eventName === "pull_request") {
    const { pull_request } = shaped(PullEvent, event, "pull request");
    return ownPull(pull_request, repo) ? asScope(pull_request) : null;
  }
  const own = shaped(z.array(Pull), pulls, "pull request").filter((pull) =>
    ownPull(pull, repo),
  );
  if (own.length !== 1)
    throw new Error(
      "a dispatched run needs one open pull request for its branch",
    );
  return asScope(own[0]);
}

export function apmLegs({ floor, ceiling }) {
  if (floor === ceiling)
    return [
      { name: `floor and ceiling ${floor}`, version: floor, role: "ceiling" },
    ];
  return [
    { name: `floor ${floor}`, version: floor, role: "floor" },
    { name: `ceiling ${ceiling}`, version: ceiling, role: "ceiling" },
  ];
}

const required = (name) => {
  const value = process.env[name];
  if (!value) {
    console.error(`apm-lane: ${name} is not set`);
    process.exit(2);
  }
  return value;
};

const dispatchedPulls = (repo, branch) =>
  JSON.parse(
    execFileSync(
      "gh",
      [
        "api",
        `repos/${repo}/pulls?state=open&per_page=100&head=${encodeURIComponent(`${repo.split("/")[0]}:${branch}`)}`,
      ],
      { encoding: "utf8" },
    ),
  );

function main() {
  const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), "..");
  const repo = required("GITHUB_REPOSITORY");
  const eventName = required("GITHUB_EVENT_NAME");
  const git = (args) =>
    execFileSync("git", args, { cwd: repoRoot, encoding: "utf8" });
  const base = git(["merge-base", "origin/main", "HEAD"]).trim();
  const changed = git(["diff", "--name-only", "-z", base, "HEAD"])
    .split("\0")
    .filter(Boolean);
  const pull = scopePull({
    eventName,
    event: JSON.parse(readFileSync(required("GITHUB_EVENT_PATH"), "utf8")),
    pulls:
      eventName === "pull_request"
        ? []
        : dispatchedPulls(repo, required("GITHUB_REF_NAME")),
    repo,
  });
  const patterns = pathsOf(readFileSync(join(repoRoot, APM_RULE), "utf8"));
  console.log(`run=${touchesApm(changed, patterns)}`);
  console.log(`legs=${JSON.stringify(apmLegs(readApmRange(repoRoot)))}`);
  console.log(`pr=${pull?.number ?? ""}`);
  console.log(`author=${pull?.author ?? ""}`);
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  main();
}
