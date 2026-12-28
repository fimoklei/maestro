import { pathToFileURL } from "node:url";
import { z } from "zod";

import { gh, ghJson, REPO, readGitHub } from "./lib/github.mjs";
import { shaped } from "./lib/shape.mjs";
import { MORE_NAMES, mainState, WORKFLOWS } from "./main-state.mjs";

const BOT = "github-actions[bot]";
const PAGE = 100;
const RESTART_DAYS = 30;
const MAX_ATTEMPTS = 50;
const NIGHT = { fromHourUtc: 22, untilHourUtc: 6 };
const DAY = 24 * 60 * 60 * 1000;
const TITLE = "Tests fail on main";
const LABELS = ["bug", "needs-triage"];
const MARKER = "<!-- maestro:full-suite-alert -->";
const SYSTEMS = { windows: "Windows", macos: "macOS" };
const UNNAMED = "- a failed test that GitHub does not name";
const HOW_IT_CLOSES =
  "Close this issue with the pull request that fixes the tests. A green run does not close it. A comment follows only when something new fails. Write notes in a comment, because this text is replaced.";

const listed = (name) => {
  const text = name.replace(/\s+/g, " ").trim();
  const longest = Math.max(
    0,
    ...[...text.matchAll(/`+/g)].map(([ticks]) => ticks.length),
  );
  const fence = "`".repeat(longest + 1);
  const pad = longest > 0 ? " " : "";
  return `- ${fence}${pad}${text}${pad}${fence}`;
};

const failures = ({ state, failing }) => {
  if (state !== "broken") return [];
  return failing.length === 0 ? [UNNAMED] : failing.map(listed);
};

const causeLine = ({ suspects }) => {
  if (suspects === null)
    return "No commit has worked here yet, so the merge that broke it is not known.";
  if (suspects.length === 0)
    return "No pull request was merged after the last commit that worked.";
  const pulls = suspects.map((number) => `#${number}`).join(", ");
  return `Merged after the last commit that worked, up to this one: ${pulls}.`;
};

const systemsIn = (state, wanted) =>
  Object.keys(SYSTEMS).filter((system) => state[system].state === wanted);

const reported = (body, system) => {
  const section = body
    .replaceAll("\r\n", "\n")
    .split("\n## ")
    .find((part) => part.startsWith(`${SYSTEMS[system]}\n`));
  return (section ?? "").split("\n").filter((line) => line.startsWith("- "));
};

const newFailures = (state, body, system) => {
  const known = Object.keys(SYSTEMS).flatMap((each) => reported(body, each));
  return failures(state[system]).filter((line) =>
    line === UNNAMED
      ? reported(body, system).length === 0
      : !known.includes(line),
  );
};

const failedBefore = (state, body, system) => {
  const now = failures(state[system]);
  return reported(body, system).filter(
    (line) => !now.includes(line) && (line !== UNNAMED || now.length === 0),
  );
};

const headline = ({ state, judged }) => {
  if (state === "broken") return `Broken at ${judged}. Failing tests:`;
  if (state === "works") return `Works at ${judged}.`;
  return judged === null
    ? "Unknown, no commit tested yet."
    : `Unknown, last tested at ${judged}.`;
};

const systemSection = (state, body, system) => {
  const now = failures(state[system]);
  const before = failedBefore(state, body, system);
  if (now.length + before.length === 0) return [];
  return [
    `## ${SYSTEMS[system]}`,
    headline(state[system]),
    ...(now.length > 0 ? [now.join("\n")] : []),
    ...(state[system].namesLeftOut ? [MORE_NAMES] : []),
    ...(now.length > 0 ? [causeLine(state[system])] : []),
    ...(before.length > 0
      ? ["Failed before, not named in the last result:", before.join("\n")]
      : []),
  ];
};

const summary = (state) => {
  const broken = systemsIn(state, "broken").map((system) => SYSTEMS[system]);
  return broken.length > 0
    ? `\`main\` is broken on ${broken.join(" and ")}.`
    : "`main` is not broken now. The tests below failed before and no fix closed this issue, so they may be unstable.";
};

const bodyAfter = (state, body) => {
  const sections = Object.keys(SYSTEMS).flatMap((system) =>
    systemSection(state, body, system),
  );
  if (sections.length === 0) return null;
  return [
    `${MARKER}\n${summary(state)}`,
    ...sections,
    "---",
    HOW_IT_CLOSES,
  ].join("\n\n");
};

const commentAfter = (state, body) => {
  const parts = systemsIn(state, "broken").flatMap((system) => {
    const lines = newFailures(state, body, system);
    return lines.length === 0
      ? []
      : [
          `New failure on ${SYSTEMS[system]} at ${state[system].judged}:`,
          lines.join("\n"),
        ];
  });
  return parts.length === 0 ? null : parts.join("\n\n");
};

const nothing = { step: "nothing" };

const updateStep = (state, { body }) => {
  const next = bodyAfter(state, body);
  if (next === null || next === body.replaceAll("\r\n", "\n").trim())
    return nothing;
  return { step: "update", body: next, comment: commentAfter(state, body) };
};

const awaitsItsFix = (state, issue, system) =>
  issue?.closingPulls.some((pull) => state[system].untested.includes(pull)) &&
  newFailures(state, issue.body, system).length === 0;

export function issueStep(state, issue) {
  if (issue?.open) return updateStep(state, issue);
  const toReport = systemsIn(state, "broken").some(
    (system) => !awaitsItsFix(state, issue, system),
  );
  return toReport ? { step: "open", body: bodyAfter(state, "") } : nothing;
}

const Issues = z.array(
  z.object({
    number: z.int().positive(),
    state: z.enum(["open", "closed"]),
    closed_at: z.iso.datetime().nullable(),
    user: z.object({ login: z.string() }).nullable(),
    body: z.string().nullable(),
    pull_request: z.unknown().optional(),
  }),
);

async function* botIssues(read) {
  for (let page = 1; ; page += 1) {
    const issues = shaped(
      Issues,
      await read(
        `${REPO}/issues?state=all&creator=${encodeURIComponent(BOT)}&per_page=${PAGE}&page=${page}`,
      ),
      "issues",
    );
    yield* issues;
    if (issues.length < PAGE) return;
  }
}

const lastReport = async ({ read, closingPulls }) => {
  const own = (await Array.fromAsync(botIssues(read))).filter(
    (issue) =>
      issue.pull_request === undefined &&
      issue.user?.login === BOT &&
      issue.body?.startsWith(MARKER),
  );
  const open = own.find(({ state }) => state === "open");
  if (open) return { ...open, open: true, closingPulls: [] };
  const [closed] = own.sort(
    (a, b) => Date.parse(b.closed_at) - Date.parse(a.closed_at),
  );
  if (closed === undefined) return null;
  return {
    ...closed,
    open: false,
    closingPulls: await closingPulls(closed.number),
  };
};

const report = async (write, issue, step, operator) => {
  if (step.step === "open")
    await write("POST", `${REPO}/issues`, {
      title: TITLE,
      body: step.body,
      labels: LABELS,
      assignees: [operator],
    });
  if (step.step !== "update") return;
  const path = `${REPO}/issues/${issue.number}`;
  if (step.comment !== null)
    await write("POST", `${path}/comments`, { body: step.comment });
  await write("PATCH", path, { title: TITLE, body: step.body });
};

const Run = z.object({
  run_attempt: z.int().positive(),
  created_at: z.iso.datetime(),
});

const mayStartAgain = async (read, run, { scheduled, now }) => {
  const { run_attempt, created_at } = shaped(
    Run,
    await read(`${REPO}/actions/runs/${run}`),
    "workflow run",
  );
  if (
    run_attempt >= MAX_ATTEMPTS ||
    now - Date.parse(created_at) >= RESTART_DAYS * DAY
  ) {
    console.log(
      `main watch: run ${run} stays unknown: GitHub starts no run again after ${RESTART_DAYS} days or ${MAX_ATTEMPTS} attempts`,
    );
    return false;
  }
  return scheduled || run_attempt === 1;
};

const atNight = (now) => {
  const hour = new Date(now).getUTCHours();
  return hour >= NIGHT.fromHourUtc || hour < NIGHT.untilHourUtc;
};

const suitesToStart = (state, { scheduled, now }) =>
  scheduled && atNight(now)
    ? Object.keys(WORKFLOWS).filter(
        (system) =>
          state[system].untested.length > 0 && !state[system].underway,
      )
    : [];

export async function watch(github, { operator, scheduled, now }) {
  const issue = await lastReport(github);
  const state = await mainState(github.read);
  const step = issueStep(state, issue);
  console.log(`main watch: issue: ${step.step}`);
  await report(github.write, issue, step, operator);
  const refused = [];
  const start = async (what, path, body) => {
    console.log(`main watch: starting ${what}`);
    try {
      await github.write("POST", `${REPO}/actions/${path}`, body);
    } catch (error) {
      refused.push(
        new Error(`GitHub refused to start ${what}`, { cause: error }),
      );
    }
  };
  const suites = suitesToStart(state, { scheduled, now });
  for (const system of suites)
    await start(
      WORKFLOWS[system],
      `workflows/${WORKFLOWS[system]}/dispatches`,
      {
        ref: "main",
      },
    );
  const runs = new Set(
    Object.keys(WORKFLOWS)
      .filter((system) => !suites.includes(system))
      .map((system) => state[system].restart),
  );
  runs.delete(null);
  for (const run of runs)
    if (await mayStartAgain(github.read, run, { scheduled, now }))
      await start(`run ${run} again`, `runs/${run}/rerun-failed-jobs`, {});
  if (refused.length > 0)
    throw new AggregateError(
      refused,
      refused.map(({ message }) => message).join("; "),
    );
}

const ClosedBy = z.object({
  closedByPullRequestsReferences: z.array(
    z.object({ number: z.int().positive() }),
  ),
});

const realGitHub = {
  read: readGitHub,
  closingPulls: async (issue) =>
    shaped(
      ClosedBy,
      ghJson([
        "issue",
        "view",
        String(issue),
        "--json",
        "closedByPullRequestsReferences",
      ]),
      "closing pull requests",
    ).closedByPullRequestsReferences.map(({ number }) => number),
  write: async (method, path, body) => {
    gh(["api", "--method", method, path, "--input", "-"], JSON.stringify(body));
  },
};

const required = (name) => {
  const value = process.env[name];
  if (!value) {
    console.error(`main-watch: ${name} is not set`);
    process.exit(2);
  }
  return value;
};

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  await watch(realGitHub, {
    operator: required("OPERATOR"),
    scheduled: required("SCHEDULED") === "true",
    now: Date.now(),
  });
}
