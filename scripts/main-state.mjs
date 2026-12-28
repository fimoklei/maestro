import { execFileSync } from "node:child_process";
import { pathToFileURL } from "node:url";
import { z } from "zod";

import { shaped } from "./lib/shape.mjs";

const REPO = "repos/{owner}/{repo}";
const WORKFLOW = "full-suite.yml";
const PARTS = { windows: /^windows \(/, macos: /^macos$/ };
const TEST_STEP = "Test";

const Runs = z.object({
  total_count: z.int(),
  workflow_runs: z.array(
    z.object({
      id: z.int(),
      run_attempt: z.int().positive(),
      head_sha: z.string(),
      status: z.string(),
      created_at: z.iso.datetime(),
    }),
  ),
});
const Jobs = z.object({
  total_count: z.int(),
  jobs: z.array(
    z.object({
      id: z.int(),
      name: z.string(),
      status: z.string(),
      conclusion: z.string().nullable(),
      steps: z.array(
        z.object({ name: z.string(), conclusion: z.string().nullable() }),
      ),
    }),
  ),
});
const Annotations = z.array(
  z.object({ annotation_level: z.string(), title: z.string().nullable() }),
);

const Comparison = z.object({
  total_commits: z.int(),
  base_commit: z.object({
    commit: z.object({ committer: z.object({ date: z.iso.datetime() }) }),
  }),
  commits: z.array(z.object({ sha: z.string() })),
});
const Pulls = z.array(
  z.object({
    number: z.int().positive(),
    merged_at: z.string().nullable(),
    merge_commit_sha: z.string().nullable(),
    updated_at: z.iso.datetime(),
  }),
);

const readOnce = (read) => {
  const answers = new Map();
  return (path) => {
    if (!answers.has(path)) answers.set(path, read(path));
    return answers.get(path);
  };
};

async function* counted(pageAt, what) {
  let seen = 0;
  for (let page = 1; ; page += 1) {
    const { total, items } = await pageAt(page);
    yield* items;
    seen += items.length;
    if (seen >= total) return;
    if (items.length === 0) throw new Error(`incomplete ${what} list`);
  }
}

const mainRuns = async (read) => {
  const runs = await Array.fromAsync(
    counted(async (page) => {
      const answer = shaped(
        Runs,
        await read(
          `${REPO}/actions/workflows/${WORKFLOW}/runs?branch=main&per_page=100&page=${page}`,
        ),
        "workflow runs",
      );
      return { total: answer.total_count, items: answer.workflow_runs };
    }, "workflow runs"),
  );
  return runs.sort(
    (a, b) =>
      Date.parse(b.created_at) - Date.parse(a.created_at) || b.id - a.id,
  );
};

const jobsOf = (read, run, attempt) =>
  Array.fromAsync(
    counted(async (page) => {
      const answer = shaped(
        Jobs,
        await read(
          `${REPO}/actions/runs/${run.id}/attempts/${attempt}/jobs?per_page=100&page=${page}`,
        ),
        "jobs",
      );
      return { total: answer.total_count, items: answer.jobs };
    }, "jobs"),
  );

const finished = ({ status }) => status === "completed";

const failedATest = (job) =>
  job.steps.some(
    ({ name, conclusion }) => name === TEST_STEP && conclusion === "failure",
  );

const verdictOf = (parts, runFinished) => {
  if (parts.some(failedATest)) return "broken";
  if (!runFinished && (parts.length === 0 || !parts.every(finished)))
    return "in progress";
  const passed = parts.every(({ conclusion }) => conclusion === "success");
  return parts.length > 0 && passed ? "works" : "unknown";
};

const partsOf = (jobs, system) =>
  jobs.filter(({ name }) => PARTS[system].test(name));

async function* results(read, runs, system) {
  for (const run of runs)
    for (let attempt = run.run_attempt; attempt > 0; attempt -= 1) {
      const parts = partsOf(await jobsOf(read, run, attempt), system);
      const over = attempt < run.run_attempt || finished(run);
      const verdict = verdictOf(parts, over);
      if (verdict !== "in progress")
        yield { verdict, commit: run.head_sha, parts };
    }
}

const latestResult = async (read, runs, system) => {
  let unknownSince = false;
  for await (const result of results(read, runs, system)) {
    if (result.verdict === "unknown") unknownSince = true;
    else if (result.verdict === "works" && unknownSince)
      return { ...result, verdict: "unknown" };
    else return result;
  }
  return { verdict: "unknown", commit: null, parts: [] };
};

const testNames = async (read, parts) => {
  const names = new Set();
  for (const { id } of parts.filter(failedATest))
    for (const note of shaped(
      Annotations,
      await read(`${REPO}/check-runs/${id}/annotations?per_page=100`),
      "annotations",
    ))
      if (note.annotation_level === "failure" && note.title)
        names.add(note.title);
  return [...names];
};

const runToRestart = async (read, [newest], system) => {
  if (newest === undefined || !finished(newest)) return null;
  const jobs = await jobsOf(read, newest, newest.run_attempt);
  if (jobs.some(failedATest)) return null;
  return verdictOf(partsOf(jobs, system), true) === "unknown"
    ? newest.id
    : null;
};

const commitsAfter = async (read, commit) => {
  let since = null;
  const commits = await Array.fromAsync(
    counted(async (page) => {
      const answer = shaped(
        Comparison,
        await read(
          `${REPO}/compare/${commit}...main?per_page=100&page=${page}`,
        ),
        "comparison",
      );
      since = Date.parse(answer.base_commit.commit.committer.date);
      return { total: answer.total_commits, items: answer.commits };
    }, "commits"),
  );
  return { since, commits: commits.map(({ sha }) => sha) };
};

async function* pullsUpdatedSince(read, since) {
  for (let page = 1; ; page += 1) {
    const pulls = shaped(
      Pulls,
      await read(
        `${REPO}/pulls?state=closed&base=main&sort=updated&direction=desc&per_page=100&page=${page}`,
      ),
      "pull requests",
    );
    yield* pulls;
    const oldest = pulls.at(-1);
    if (oldest === undefined || Date.parse(oldest.updated_at) < since) return;
  }
}

const mergedAfter = async (read, commit) => {
  if (commit === null) return [];
  const { since, commits } = await commitsAfter(read, commit);
  if (commits.length === 0) return [];
  const mergedAs = new Map();
  for await (const pull of pullsUpdatedSince(read, since))
    if (pull.merged_at !== null)
      mergedAs.set(pull.merge_commit_sha, pull.number);
  return commits.flatMap((sha) => mergedAs.get(sha) ?? []);
};

export async function mainState(read) {
  const once = readOnce(read);
  const runs = await mainRuns(once);
  const systemState = async (system) => {
    const { verdict, commit, parts } = await latestResult(once, runs, system);
    return {
      state: verdict,
      judged: commit,
      failing: await testNames(once, parts),
      untested: await mergedAfter(once, commit),
      restart: await runToRestart(once, runs, system),
    };
  };
  return {
    windows: await systemState("windows"),
    macos: await systemState("macos"),
  };
}

const NAMES_PER_JOB = 10;

const headline = ({ state, judged }) => {
  const commit = judged?.slice(0, 8);
  if (state !== "unknown") return `${state} at ${commit}`;
  return commit === undefined
    ? "unknown, no commit tested yet"
    : `unknown, last tested at ${commit}`;
};

const failingLines = ({ state, failing }) => {
  if (state !== "broken") return [];
  if (failing.length === 0)
    return ["  GitHub does not name the failing tests."];
  const more =
    failing.length < NAMES_PER_JOB
      ? []
      : [`  There may be more: GitHub names at most ${NAMES_PER_JOB} per job.`];
  return ["  Failing tests:", ...failing.map((name) => `  - ${name}`), ...more];
};

const untestedLines = ({ judged, untested }) => {
  if (judged === null) return [];
  if (untested.length === 0) return ["  Every merged pull request is tested."];
  const numbers = untested.map((number) => `#${number}`).join(", ");
  return [`  Merged but not tested yet: ${numbers}`];
};

export function answer(state) {
  const systems = Object.entries(state);
  const releasable = systems.every(
    ([, system]) => system.state === "works" && system.untested.length === 0,
  );
  return {
    text: systems
      .flatMap(([name, system]) => [
        `${name}: ${headline(system)}`,
        ...failingLines(system),
        ...untestedLines(system),
      ])
      .join("\n"),
    exitCode: releasable ? 0 : 1,
  };
}

const readGitHub = async (path) =>
  JSON.parse(
    execFileSync("gh", ["api", path], {
      encoding: "utf8",
      maxBuffer: 64 * 1024 * 1024,
      stdio: ["ignore", "pipe", "inherit"],
    }),
  );

async function main() {
  try {
    const { text, exitCode } = answer(await mainState(readGitHub));
    console.log(text);
    process.exitCode = exitCode;
  } catch (error) {
    console.error(
      `main:state could not read GitHub, so the state of main is not known: ${error.message}`,
    );
    process.exitCode = 2;
  }
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  await main();
}
