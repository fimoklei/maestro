import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";

import { LINE_KINDS } from "./apm-gate.mjs";

const RETRIES = 3;

export function nextStep({ legs, attempt }) {
  const verdicts = legs.map((leg) => leg.verdict);
  if (verdicts.includes("decision-needed")) return "hold";
  if (verdicts.includes(null)) return "none";
  if (verdicts.includes("inconclusive"))
    return attempt > RETRIES ? "hold" : "retry";
  return "clear";
}

const VERDICTS = ["merge", "decision-needed", "inconclusive"];
const CODE_SPAN_SAFE = /^[^`\n\r]{1,300}$/;

const isGateLine = (line) =>
  typeof line === "object" &&
  line !== null &&
  LINE_KINDS.includes(line.kind) &&
  typeof line.name === "string" &&
  CODE_SPAN_SAFE.test(line.name);

const parsed = (text) => {
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
};

const isGateFile = (file, role) =>
  file !== null &&
  file.role === role &&
  VERDICTS.includes(file.verdict) &&
  Array.isArray(file.summary) &&
  file.summary.every(isGateLine);

export const MARKER = "<!-- maestro:apm-held-bump -->";

export function commentBody({ legs, runUrl, head }) {
  const rows = legs.map(
    (leg) =>
      `| ${leg.version} | ${leg.role} | ${leg.verdict ?? "no verdict"} |`,
  );
  const sections = legs
    .filter((leg) => leg.summary.length > 0)
    .flatMap((leg) => [
      `### apm ${leg.version} (${leg.role})`,
      "",
      ...leg.summary.map(({ kind, name }) => `- ${kind}: \`${name}\``),
      "",
    ]);
  return [
    MARKER,
    "## apm bump held",
    "",
    "| apm | Leg | Verdict |",
    "| --- | --- | --- |",
    ...rows,
    "",
    ...sections,
    `Captures: the artefacts of [the run that judged ${head.slice(0, 7)}](${runUrl}).`,
    "",
  ].join("\n");
}

const retryMark = (attempt) => `apm-retry-${attempt}`;

const MARKING_JOB = "apm-held-bump";
const MARKING_STEP = "Upload the retry mark";

const markedByHeldBump = (jobs) =>
  jobs.some(
    (job) =>
      job.name === MARKING_JOB &&
      job.steps.some(
        (step) => step.name === MARKING_STEP && step.conclusion === "success",
      ),
  );

export function runsToRetry(runs) {
  return runs
    .filter(
      (run) =>
        run.status === "completed" &&
        run.conclusion === "failure" &&
        run.attempt <= RETRIES &&
        markedByHeldBump(run.jobs),
    )
    .map((run) => run.id);
}

export const ownHeads = (pulls, repo) =>
  pulls
    .filter((pull) => pull.head.repo?.full_name === repo)
    .map((pull) => pull.head.sha);

export function readLeg(expected, text) {
  const file = text === null ? null : parsed(text);
  if (!isGateFile(file, expected.role))
    return { ...expected, verdict: null, summary: [] };
  return {
    ...expected,
    verdict: file.verdict,
    summary: file.summary.map(({ kind, name }) => ({ kind, name })),
  };
}

const gh = (args, input) =>
  execFileSync("gh", args, {
    encoding: "utf8",
    input,
    stdio: ["pipe", "pipe", "inherit"],
  });
const ghJson = (args) => JSON.parse(gh(args));
const ghSend = (method, path, body) =>
  gh(["api", "--method", method, path, "--input", "-"], JSON.stringify(body));

const required = (name) => {
  const value = process.env[name];
  if (!value) {
    console.error(`apm-held-bump: ${name} is not set`);
    process.exit(2);
  }
  return value;
};

const verdictText = (dir, version, onlyLeg) => {
  const paths = [join(dir, `apm-verdict-${version}`, "verdict.json")];
  if (onlyLeg) paths.push(join(dir, "verdict.json"));
  const found = paths.find((path) => existsSync(path));
  return found === undefined ? null : readFileSync(found, "utf8");
};

const heldComment = (repo, pr) =>
  ghJson([
    "api",
    "--paginate",
    "--slurp",
    `repos/${repo}/issues/${pr}/comments?per_page=100`,
  ])
    .flat()
    .find(
      (comment) =>
        comment.user?.login === "github-actions[bot]" &&
        comment.body.startsWith(MARKER),
    );

const writeComment = (repo, pr, body) => {
  const existing = heldComment(repo, pr);
  if (existing === undefined)
    ghSend("POST", `repos/${repo}/issues/${pr}/comments`, { body });
  else
    ghSend("PATCH", `repos/${repo}/issues/comments/${existing.id}`, { body });
};

const hold = (repo, pr, label, operator, body) => {
  writeComment(repo, pr, body);
  ghSend("POST", `repos/${repo}/issues/${pr}/labels`, { labels: [label] });
  ghSend("POST", `repos/${repo}/issues/${pr}/assignees`, {
    assignees: [operator],
  });
};

const clear = (repo, pr, label) => {
  const labels = ghJson(["api", `repos/${repo}/issues/${pr}/labels`]);
  if (labels.some((each) => each.name === label))
    gh([
      "api",
      "--method",
      "DELETE",
      `repos/${repo}/issues/${pr}/labels/${encodeURIComponent(label)}`,
    ]);
};

function report(verdictDir, outDir) {
  const repo = required("GITHUB_REPOSITORY");
  const pr = Number(required("PR_NUMBER"));
  const attempt = Number(required("RUN_ATTEMPT"));
  const expected = JSON.parse(required("LEGS"));
  const legs = expected.map(({ version, role }) =>
    readLeg(
      { version, role },
      verdictText(verdictDir, version, expected.length === 1),
    ),
  );
  const step = nextStep({ legs, attempt });
  console.log(`apm held bump: ${step}`);
  if (step === "hold")
    hold(
      repo,
      pr,
      required("HELD_LABEL"),
      required("OPERATOR"),
      commentBody({
        legs,
        runUrl: required("RUN_URL"),
        head: required("HEAD_SHA"),
      }),
    );
  if (step === "clear") clear(repo, pr, required("HELD_LABEL"));
  if (step === "retry") {
    mkdirSync(outDir, { recursive: true });
    writeFileSync(join(outDir, retryMark(attempt)), `${attempt}\n`);
  }
  const output = process.env.GITHUB_OUTPUT;
  if (output) writeFileSync(output, `step=${step}\n`, { flag: "a" });
}

function retry() {
  const repo = required("GITHUB_REPOSITORY");
  const workflow = required("CI_WORKFLOW");
  const heads = ownHeads(
    ghJson([
      "api",
      "--paginate",
      "--slurp",
      `repos/${repo}/pulls?state=open&per_page=100`,
    ]).flat(),
    repo,
  );
  const runs = heads.flatMap((sha) => {
    const latest = ghJson([
      "api",
      `repos/${repo}/actions/workflows/${workflow}/runs?head_sha=${sha}&per_page=1`,
    ]).workflow_runs[0];
    if (latest === undefined) return [];
    const { jobs } = ghJson([
      "api",
      `repos/${repo}/actions/runs/${latest.id}/attempts/${latest.run_attempt}/jobs?per_page=100`,
    ]);
    return [
      {
        id: latest.id,
        attempt: latest.run_attempt,
        status: latest.status,
        conclusion: latest.conclusion,
        jobs,
      },
    ];
  });
  for (const id of runsToRetry(runs)) {
    console.log(`apm held bump: re-running the failed jobs of run ${id}`);
    gh(["run", "rerun", String(id), "--failed", "--repo", repo]);
  }
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [mode, ...rest] = process.argv.slice(2);
  if (mode === "report" && rest.length === 2) report(rest[0], rest[1]);
  else if (mode === "retry" && rest.length === 0) retry();
  else {
    console.error(
      "usage: apm-held-bump.mjs report <verdict-dir> <mark-dir> | retry",
    );
    process.exit(2);
  }
}
