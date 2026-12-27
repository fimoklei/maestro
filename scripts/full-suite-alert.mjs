import { execFileSync } from "node:child_process";
import { pathToFileURL } from "node:url";
import { z } from "zod";

import { shaped } from "./lib/shape.mjs";

export const MARKER = "<!-- maestro:full-suite-alert -->";

const TITLE = "The full suite fails on main";
const LABELS = ["bug", "needs-triage"];
const TEST_STEP = "Test";
const NO_RUNNER = /not acquired by Runner/i;

const PASSED = [null, "success", "skipped"];

const causeOf = (job, messagesOf) => {
  const step = job.steps.find(({ conclusion }) => conclusion === "failure");
  if (step?.name === TEST_STEP) return "a test failed";
  if (step !== undefined) return `the step "${step.name}" failed`;
  if (messagesOf(job.id).some((message) => NO_RUNNER.test(message)))
    return "no runner was free";
  return `GitHub reports ${job.conclusion}`;
};

export const failedJobs = (jobs, messagesOf) =>
  jobs
    .filter(({ conclusion }) => !PASSED.includes(conclusion))
    .map((job) => ({ name: job.name, cause: causeOf(job, messagesOf) }));

export const alertBody = ({ failed, sha, runUrl }) =>
  [
    MARKER,
    `The full suite failed on \`main\` at ${sha.slice(0, 8)}: ${runUrl}`,
    "",
    ...failed.map(({ name, cause }) => `- \`${name}\`: ${cause}`),
    "",
    "Close this issue once the full suite passes on `main`. A failure while it is open adds a comment here.",
    "",
  ].join("\n");

const OpenIssues = z.array(
  z.object({
    number: z.int().positive(),
    user: z.object({ login: z.string() }).nullable(),
    body: z.string().nullable(),
    pull_request: z.unknown().optional(),
  }),
);

export const ownAlert = (listed) =>
  shaped(OpenIssues, listed, "open issues").find(
    (issue) =>
      issue.pull_request === undefined &&
      issue.user?.login === "github-actions[bot]" &&
      issue.body?.startsWith(MARKER),
  )?.number ?? null;

const JobPages = z.array(
  z.object({
    jobs: z.array(
      z.object({
        id: z.int(),
        name: z.string(),
        conclusion: z.string().nullable(),
        steps: z.array(
          z.object({ name: z.string(), conclusion: z.string().nullable() }),
        ),
      }),
    ),
  }),
);
const Annotations = z.array(z.object({ message: z.string().nullable() }));

const required = (name) => {
  const value = process.env[name];
  if (!value) {
    console.error(`full-suite-alert: ${name} is not set`);
    process.exit(2);
  }
  return value;
};

const gh = (args, input) =>
  execFileSync("gh", ["api", ...args], {
    encoding: "utf8",
    input,
    stdio: ["pipe", "pipe", "inherit"],
  });
const pages = (path) => JSON.parse(gh(["--paginate", "--slurp", path]));
const post = (path, body) =>
  gh(["--method", "POST", path, "--input", "-"], JSON.stringify(body));

function main() {
  const repo = required("GITHUB_REPOSITORY");
  const run = required("GITHUB_RUN_ID");
  const attempt = required("GITHUB_RUN_ATTEMPT");
  const jobs = shaped(
    JobPages,
    pages(
      `repos/${repo}/actions/runs/${run}/attempts/${attempt}/jobs?per_page=100`,
    ),
    "jobs",
  ).flatMap((page) => page.jobs);
  const failed = failedJobs(jobs, (id) =>
    shaped(
      Annotations,
      pages(`repos/${repo}/check-runs/${id}/annotations?per_page=100`).flat(),
      "annotations",
    ).map(({ message }) => message ?? ""),
  );
  const body = alertBody({
    failed,
    sha: required("GITHUB_SHA"),
    runUrl: `${required("GITHUB_SERVER_URL")}/${repo}/actions/runs/${run}`,
  });
  console.log(body);
  if (process.argv.includes("--print")) return;
  const open = ownAlert(
    pages(`repos/${repo}/issues?state=open&per_page=100`).flat(),
  );
  if (open === null)
    post(`repos/${repo}/issues`, {
      title: TITLE,
      body,
      labels: LABELS,
      assignees: [required("OPERATOR")],
    });
  else post(`repos/${repo}/issues/${open}/comments`, { body });
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  main();
}
