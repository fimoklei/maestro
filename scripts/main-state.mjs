import { pathToFileURL } from "node:url";
import { z } from "zod";

import { REPO, readGitHub } from "./lib/github.mjs";
import { shaped } from "./lib/shape.mjs";

export const WORKFLOWS = {
  windows: "windows-suite.yml",
  macos: "macos-suite.yml",
};
const SHARED_WORKFLOW = "full-suite.yml";
const PARTS = { windows: /^windows \(/, macos: /^macos$/ };
const TEST_STEP = "Test";
const NOT_FOUND = /\bHTTP 404$/;
const RUNS_PER_PAGE = 100;
const NAMES_PER_JOB = 10;
export const MORE_NAMES = `There may be more: GitHub names at most ${NAMES_PER_JOB} per job.`;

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
      started_at: z.iso.datetime().nullable(),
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
  let expected;
  for (let page = 1; ; page += 1) {
    const { total, items } = await pageAt(page);
    expected ??= total;
    yield* items;
    seen += items.length;
    if (seen >= expected) return;
    if (items.length === 0) throw new Error(`incomplete ${what} list`);
  }
}

const runsOf = (read, workflow) =>
  counted(async (page) => {
    const answer = shaped(
      Runs,
      await read(
        `${REPO}/actions/workflows/${workflow}/runs?branch=main&per_page=${RUNS_PER_PAGE}&page=${page}`,
      ),
      "workflow runs",
    );
    return { total: answer.total_count, items: answer.workflow_runs };
  }, "workflow runs");

const newestFirst = (a, b) =>
  Date.parse(b.created_at) - Date.parse(a.created_at) || b.id - a.id;

async function* merged(lists) {
  const queues = lists.map((list) => ({ list, next: null }));
  for (;;) {
    for (const queue of queues) queue.next ??= await queue.list.next();
    const [first] = queues
      .filter(({ next }) => !next.done)
      .sort((a, b) => newestFirst(a.next.value, b.next.value));
    if (first === undefined) return;
    yield first.next.value;
    first.next = null;
  }
}

async function* sharedRuns(read) {
  try {
    yield* runsOf(read, SHARED_WORKFLOW);
  } catch (error) {
    if (!NOT_FOUND.test(error.message)) throw error;
  }
}

const mainRuns = (read, system) => ({
  [Symbol.asyncIterator]: () =>
    merged([runsOf(read, WORKFLOWS[system]), sharedRuns(read)]),
});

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
  for await (const run of runs)
    for (let attempt = run.run_attempt; attempt > 0; attempt -= 1) {
      const parts = partsOf(await jobsOf(read, run, attempt), system);
      const over = attempt < run.run_attempt || finished(run);
      const verdict = verdictOf(parts, over);
      if (verdict !== "in progress")
        yield { verdict, commit: run.head_sha, parts, run, attempt };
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

const lastWorking = async (read, runs, system) => {
  for await (const { verdict, commit } of results(read, runs, system))
    if (verdict === "works") return commit;
  return null;
};

const namesIn = async (read, { id }) =>
  shaped(
    Annotations,
    await read(`${REPO}/check-runs/${id}/annotations?per_page=100`),
    "annotations",
  ).filter((note) => note.annotation_level === "failure" && note.title);

const copiedFrom = async (read, job, run, attempt) => {
  const earlier = attempt > 1 ? await jobsOf(read, run, attempt - 1) : [];
  return earlier.find(
    ({ name, started_at }) =>
      name === job.name && started_at === job.started_at,
  );
};

const namesOf = async (read, job, run, attempt) => {
  const named = await namesIn(read, job);
  if (named.length > 0) return named;
  const original = await copiedFrom(read, job, run, attempt);
  return original === undefined
    ? []
    : namesOf(read, original, run, attempt - 1);
};

const testNames = async (read, { parts, run, attempt }) => {
  const names = new Set();
  let namesLeftOut = false;
  for (const job of parts.filter(failedATest)) {
    const named = await namesOf(read, job, run, attempt);
    if (named.length >= NAMES_PER_JOB) namesLeftOut = true;
    for (const { title } of named) names.add(title);
  }
  return { failing: [...names], namesLeftOut };
};

const newestOf = async (runs) => {
  const newest = [];
  for await (const run of runs) {
    newest.push(run);
    if (newest.length === RUNS_PER_PAGE) break;
  }
  return newest;
};

const runToRestart = async (read, runs, system) => {
  const recent = await newestOf(runs);
  const [newest] = recent;
  if (newest === undefined || !recent.every(finished)) return null;
  const jobs = await jobsOf(read, newest, newest.run_attempt);
  if (jobs.some(failedATest)) return null;
  return verdictOf(partsOf(jobs, system), true) === "unknown"
    ? newest.id
    : null;
};

const commitsBetween = async (read, commit, last) => {
  let since = null;
  const commits = await Array.fromAsync(
    counted(async (page) => {
      const answer = shaped(
        Comparison,
        await read(
          `${REPO}/compare/${commit}...${last}?per_page=100&page=${page}`,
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

const mergedBetween = async (read, commit, last) => {
  const { since, commits } = await commitsBetween(read, commit, last);
  if (commits.length === 0) return [];
  const mergedAs = new Map();
  for await (const pull of pullsUpdatedSince(read, since))
    if (pull.merged_at !== null)
      mergedAs.set(pull.merge_commit_sha, pull.number);
  return commits.flatMap((sha) => mergedAs.get(sha) ?? []);
};

const isUnderway = async (runs) => !(await newestOf(runs)).every(finished);

const mergedSinceWorking = async (read, runs, system, broken) => {
  const worked = await lastWorking(read, runs, system);
  return worked === null ? null : mergedBetween(read, worked, broken);
};

export async function mainState(read) {
  const once = readOnce(read);
  const systemState = async (system) => {
    const runs = mainRuns(once, system);
    const result = await latestResult(once, runs, system);
    const { verdict, commit } = result;
    return {
      state: verdict,
      judged: commit,
      ...(await testNames(once, result)),
      suspects:
        verdict === "broken"
          ? await mergedSinceWorking(once, runs, system, commit)
          : [],
      untested:
        commit === null ? [] : await mergedBetween(once, commit, "main"),
      underway: await isUnderway(runs),
      restart: await runToRestart(once, runs, system),
    };
  };
  return {
    windows: await systemState("windows"),
    macos: await systemState("macos"),
  };
}

const headline = ({ state, judged }) => {
  const commit = judged?.slice(0, 8);
  if (state !== "unknown") return `${state} at ${commit}`;
  return commit === undefined
    ? "unknown, no commit tested yet"
    : `unknown, last tested at ${commit}`;
};

const failingLines = ({ state, failing, namesLeftOut }) => {
  if (state !== "broken") return [];
  if (failing.length === 0)
    return ["  GitHub does not name the failing tests."];
  return [
    "  Failing tests:",
    ...failing.map((name) => `  - ${name}`),
    ...(namesLeftOut ? [`  ${MORE_NAMES}`] : []),
  ];
};

const untestedLines = ({ judged, untested }) => {
  if (judged === null) return [];
  if (untested.length === 0) return ["  Every merged pull request is tested."];
  const numbers = untested.map((number) => `#${number}`).join(", ");
  return [`  Merged but not tested yet: ${numbers}`];
};

const fullyTested = ({ state, untested }) =>
  state === "works" && untested.length === 0;

const mergeLine = (systems) => {
  const broken = systems
    .filter(([, { state }]) => state === "broken")
    .map(([name]) => name);
  if (broken.length === 0) return "Merge: no system is broken.";
  const verb = broken.length === 1 ? "is" : "are";
  return `Merge: ${broken.join(" and ")} ${verb} broken, so the operator decides.`;
};

const releaseLine = (releasable) =>
  releasable
    ? "Release: ready."
    : "Release: not ready, so this command exits with 1.";

export function textAndExitCode(state, { forMerge = false } = {}) {
  const systems = Object.entries(state);
  const systemLines = systems.flatMap(([name, system]) => [
    `${name}: ${headline(system)}`,
    ...failingLines(system),
    ...untestedLines(system),
  ]);
  if (forMerge)
    return {
      text: [...systemLines, mergeLine(systems)].join("\n"),
      exitCode: systems.some(([, system]) => system.state === "broken") ? 1 : 0,
    };
  const releasable =
    fullyTested(state.windows) && state.macos.state !== "broken";
  return {
    text: [
      ...systemLines,
      mergeLine(systems),
      releaseLine(releasable),
      ...(releasable && !fullyTested(state.macos)
        ? ["A release does not wait for macOS, which is not fully tested."]
        : []),
    ].join("\n"),
    exitCode: releasable ? 0 : 1,
  };
}

async function main(options) {
  if (options.some((option) => option !== "--merge")) {
    console.error("usage: pnpm main:state [--merge]");
    process.exitCode = 2;
    return;
  }
  try {
    const { text, exitCode } = textAndExitCode(await mainState(readGitHub), {
      forMerge: options.includes("--merge"),
    });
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
  await main(process.argv.slice(2));
}
