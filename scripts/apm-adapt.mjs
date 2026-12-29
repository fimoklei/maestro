import { execFileSync } from "node:child_process";
import {
  appendFileSync,
  existsSync,
  readFileSync,
  writeFileSync,
} from "node:fs";
import { join, posix, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { z } from "zod";

import { committedOid } from "./apm-fixture-commit.mjs";
import { readApmRange, withReadmeRange } from "./apm-range.mjs";
import { caseNames } from "./apm-record.mjs";
import {
  exitChanges,
  markRows,
  refreshedExits,
  withExits,
  writeChanged,
} from "./capture-apm-fixtures.mjs";
import { shaped } from "./lib/shape.mjs";

const VERSION = /^\d+\.\d+\.\d+$/;
const RENOVATE = "renovate[bot]";
const BODY_LIMIT = 60_000;

const versionOf = (version) => {
  if (!VERSION.test(version))
    throw new Error(`not a version number: ${version}`);
  return version;
};

export function adaptBranch({ author, labels, version, heldLabel }) {
  const checked = versionOf(version);
  if (author !== RENOVATE || !labels.includes(heldLabel)) return null;
  return `apm-adapt/${checked}`;
}

const MAY_CHANGE_DIRS = [
  "docs/",
  "tests/",
  "packages/core/src/",
  "packages/server/src/",
];
const ROOT_README = "README.md";
const MAY_CHANGE_FILES = ["LEARNINGS.md", "apm-range.json", ROOT_README];

const mayChange = (path) =>
  posix.normalize(path) === path &&
  (MAY_CHANGE_FILES.includes(path) ||
    MAY_CHANGE_DIRS.some((dir) => path.startsWith(dir)));

const PLAIN_FILE = /^100(644|755)$/;

export function adaptChanges(raw, read) {
  const entries = raw
    .split("\n")
    .filter(Boolean)
    .map((line) => {
      const [meta = "", path = ""] = line.split("\t");
      const [, mode = "", , , status = ""] = meta.split(" ");
      if (!mayChange(path))
        throw new Error(`outside what the apm agent may change: ${path}`);
      if (status !== "D" && !PLAIN_FILE.test(mode))
        throw new Error(`not a plain file: ${path}`);
      return { status, path };
    });
  if (entries.length === 0) return null;
  return {
    additions: entries
      .filter(({ status }) => status !== "D")
      .map(({ path }) => ({ path, contents: read(path) })),
    deletions: entries
      .filter(({ status }) => status === "D")
      .map(({ path }) => ({ path })),
  };
}

const Range = z.object({ floor: z.string(), ceiling: z.string() }).loose();

const rangeOf = (text) => shaped(Range, JSON.parse(text), "apm-range.json");

export function withCeiling(text, version) {
  return `${JSON.stringify({ ...rangeOf(text), ceiling: versionOf(version) }, null, 2)}\n`;
}

export function keepsRange(main, after, version) {
  const [was, is] = [main, after].map(rangeOf);
  if (was.floor !== is.floor || is.ceiling !== version)
    throw new Error("the apm agent may move only sourceRead");
}

export function keepsReadme(main, after, range) {
  if (after !== withReadmeRange(main, range))
    throw new Error("README.md may change only its apm range");
}

export function keepsCaptures(fixtures, capture) {
  for (const { name, contents } of fixtures) {
    const captured = capture(name);
    if (captured !== null && captured !== contents)
      throw new Error(`not the capture CI made: ${name}`);
  }
}

const fenceFor = (text) =>
  "`".repeat(
    Math.max(3, ...[...text.matchAll(/`+/g)].map(([run]) => run.length + 1)),
  );

export function evidenceMarkdown(fixtures) {
  if (fixtures.length === 0)
    return "## Fixtures, old against new\n\nNo fixture changed.\n";
  return [
    "## Fixtures, old against new",
    "",
    ...fixtures.flatMap(({ name, diff, exit }) => {
      const fence = fenceFor(diff);
      return [
        `### \`${name}\``,
        "",
        ...(exit ? [`Exit ${exit.from} → ${exit.to}.`, ""] : []),
        ...(diff === ""
          ? ["Output unchanged.", ""]
          : [`${fence}diff`, diff, fence, ""]),
      ];
    }),
  ].join("\n");
}

const BRIEF_PLACEHOLDERS = [
  "VERSION",
  "FROM",
  "EVIDENCE",
  "SOURCE_DIFF",
  "ISSUES",
  "SUMMARY",
];

export function briefFor(template, env) {
  return BRIEF_PLACEHOLDERS.reduce((brief, name) => {
    if (!env[name]) throw new Error(`the brief needs ${name}`);
    return brief.replaceAll(`$${name}`, env[name]);
  }, template);
}

const OpenIssues = z.array(
  z.object({
    number: z.int().positive(),
    title: z.string(),
    author_association: z.string(),
    pull_request: z.unknown().optional(),
  }),
);

const NAMES_APM_VERSION = /\bapm\b.*\d+\.\d+\.\d+/i;

export function openApmIssues(listed) {
  const lines = shaped(OpenIssues, listed, "open issues")
    .filter(
      (issue) =>
        issue.pull_request === undefined && NAMES_APM_VERSION.test(issue.title),
    )
    .map(({ number, title, author_association }) =>
      author_association === "OWNER"
        ? `- #${number} ${title}\n`
        : `- #${number} (title by someone else, left out)\n`,
    );
  return lines.join("") || "No open issue names an apm version.\n";
}

export function pullBody({ version, summary, evidence, runUrl, bump }) {
  const head = [
    `Adapts Maestro to apm ${version}, held on #${bump}. Made by the apm agent from [this run](${runUrl}); merge or close it.`,
    "",
  ].join("\n");
  const room = BODY_LIMIT - head.length - evidence.length - 100;
  const kept =
    summary.length > room
      ? `${summary.slice(0, Math.max(0, room))}\n\n(summary cut)`
      : summary;
  return [head, kept, "", evidence].join("\n").slice(0, BODY_LIMIT);
}

const required = (name) => {
  const value = process.env[name];
  if (!value) {
    console.error(`apm-adapt: ${name} is not set`);
    process.exit(2);
  }
  return value;
};

const gh = (args, input) =>
  execFileSync("gh", args, {
    encoding: "utf8",
    input,
    stdio: ["pipe", "pipe", "inherit"],
  });

const output = (pairs) =>
  appendFileSync(
    required("GITHUB_OUTPUT"),
    Object.entries(pairs)
      .map(([key, value]) => `${key}=${value}\n`)
      .join(""),
  );

const RunEvent = z.object({
  workflow_run: z.object({
    id: z.int(),
    conclusion: z.string().nullable(),
    pull_requests: z.array(z.object({ number: z.int().positive() })),
  }),
});

const Pull = z.object({
  state: z.string(),
  user: z.object({ login: z.string() }),
  labels: z.array(z.object({ name: z.string() })),
  head: z.object({
    sha: z.string().regex(/^[0-9a-f]{40}$/),
    repo: z.object({ full_name: z.string() }).nullable(),
  }),
});

const Contents = z.object({ content: z.string() });

const OpenPulls = z.array(z.object({ number: z.int().positive() }));

const pullOpenFrom = (repo, branch) =>
  shaped(
    OpenPulls,
    JSON.parse(
      gh([
        "api",
        `repos/${repo}/pulls?state=open&head=${encodeURIComponent(`${repo.split("/")[0]}:${branch}`)}`,
      ]),
    ),
    "open pull requests",
  ).length > 0;

const branchExists = (repo, branch) => {
  try {
    gh(["api", `repos/${repo}/branches/${encodeURIComponent(branch)}`]);
    return true;
  } catch {
    return false;
  }
};

function find() {
  const repo = required("GITHUB_REPOSITORY");
  const event = shaped(
    RunEvent,
    JSON.parse(readFileSync(required("GITHUB_EVENT_PATH"), "utf8")),
    "workflow run",
  ).workflow_run;
  const none = () => output({ pr: "" });
  const [first] = event.pull_requests;
  if (event.conclusion !== "failure" || first === undefined) return none();
  const pull = shaped(
    Pull,
    JSON.parse(gh(["api", `repos/${repo}/pulls/${first.number}`])),
    "pull request",
  );
  if (pull.state !== "open" || pull.head.repo?.full_name !== repo)
    return none();
  const range = shaped(
    Contents,
    JSON.parse(
      gh(["api", `repos/${repo}/contents/apm-range.json?ref=${pull.head.sha}`]),
    ),
    "contents",
  );
  const { ceiling } = rangeOf(
    Buffer.from(range.content, "base64").toString("utf8"),
  );
  const branch = adaptBranch({
    author: pull.user.login,
    labels: pull.labels.map((label) => label.name),
    version: ceiling,
    heldLabel: required("HELD_LABEL"),
  });
  if (branch === null || pullOpenFrom(repo, branch)) return none();
  console.log(
    `apm agent: adapting #${first.number} to apm ${ceiling} on ${branch}`,
  );
  output({
    pr: first.number,
    version: ceiling,
    run_id: event.id,
  });
}

function issues(listPath) {
  const pages = JSON.parse(
    gh([
      "api",
      "--paginate",
      "--slurp",
      `repos/${required("GITHUB_REPOSITORY")}/issues?state=open&per_page=100`,
    ]),
  );
  writeFileSync(listPath, openApmIssues(pages.flat()));
}

const Verdict = z.object({
  role: z.literal("ceiling"),
  captures: z.record(z.string(), z.string()),
  exits: z.record(z.string(), z.int().nullable()).default({}),
});

function prepare(verdictPath, capturesDir, workRoot, evidencePath) {
  const work = resolve(workRoot);
  const range = join(work, "apm-range.json");
  writeFileSync(
    range,
    withCeiling(readFileSync(range, "utf8"), required("VERSION")),
  );
  const rootReadme = join(work, ROOT_README);
  writeFileSync(
    rootReadme,
    withReadmeRange(readFileSync(rootReadme, "utf8"), readApmRange(work)),
  );
  const verdict = shaped(
    Verdict,
    JSON.parse(readFileSync(verdictPath, "utf8")),
    "gate result",
  );
  const results = new Map(
    Object.entries(verdict.captures).filter(([name]) =>
      caseNames.includes(name),
    ),
  );
  const written = writeChanged(work, capturesDir, results);
  const readme = join(work, "tests/fixtures/README.md");
  const before = readFileSync(readme, "utf8");
  const after = withExits(
    markRows(before, results),
    refreshedExits(results, new Map(Object.entries(verdict.exits))),
  );
  writeFileSync(readme, after);
  writeFileSync(
    evidencePath,
    evidenceMarkdown(fixtureEvidence(work, written, [], before, after)),
  );
  console.log(`apm agent: ${written.length} fixture(s) refreshed`);
}

const FIXTURES = "tests/fixtures/";
const README = `${FIXTURES}README.md`;

const fixtureEvidence = (work, names, staged, before, after) => {
  const changed = new Map(
    exitChanges(before, after).map(({ name, from, to }) => [
      name,
      { from, to },
    ]),
  );
  return fixtureDiffs(
    work,
    [...new Set([...names, ...changed.keys()])],
    staged,
  ).map((each) =>
    changed.has(each.name) ? { ...each, exit: changed.get(each.name) } : each,
  );
};

const fixtureDiffs = (work, names, staged) =>
  names.map((name) => ({
    name,
    diff: execFileSync(
      "git",
      [
        "-C",
        work,
        "diff",
        ...staged,
        "--no-color",
        "-U1",
        "--",
        `${FIXTURES}${name}`,
      ],
      { encoding: "utf8" },
    )
      .split("\n")
      .filter((line) => !/^(diff --git|index |--- |\+\+\+ )/.test(line))
      .join("\n")
      .trim(),
  }));

const MUTATION = `mutation ($input: CreateCommitOnBranchInput!) {
  createCommitOnBranch(input: $input) { commit { oid } }
}`;

const CreatedPull = z.object({ number: z.int().positive() });

function open(workRoot, summaryPath, capturesDir) {
  const work = resolve(workRoot);
  const repo = required("GITHUB_REPOSITORY");
  const version = versionOf(required("VERSION"));

  const branch = `apm-adapt/${version}`;
  const git = (args) =>
    execFileSync("git", ["-C", work, ...args], { encoding: "utf8" });
  const mainSha = git(["rev-parse", "HEAD"]).trim();
  git(["add", "-A"]);
  keepsRange(
    git(["show", `${mainSha}:apm-range.json`]),
    readFileSync(join(work, "apm-range.json"), "utf8"),
    version,
  );
  keepsReadme(
    git(["show", `${mainSha}:${ROOT_README}`]),
    readFileSync(join(work, ROOT_README), "utf8"),
    readApmRange(work),
  );
  const changes = adaptChanges(
    git(["diff", "--cached", "--raw", "--no-renames", "--no-abbrev"]),
    (path) => readFileSync(join(work, path)).toString("base64"),
  );
  if (changes === null) {
    console.log("apm agent: no change to propose");
    return;
  }
  const fixtures = changes.additions
    .filter(({ path }) => path.startsWith(FIXTURES))
    .map(({ path, contents }) => ({
      name: path.slice(FIXTURES.length),
      contents: Buffer.from(contents, "base64").toString("utf8"),
    }));
  keepsCaptures(fixtures, (name) =>
    caseNames.includes(name) && existsSync(join(capturesDir, name))
      ? readFileSync(join(capturesDir, name), "utf8")
      : null,
  );
  const evidence = evidenceMarkdown(
    fixtureEvidence(
      work,
      fixtures
        .map(({ name }) => name)
        .filter((name) => caseNames.includes(name)),
      ["--cached"],
      git(["show", `${mainSha}:${README}`]),
      readFileSync(join(work, README), "utf8"),
    ),
  );
  if (branchExists(repo, branch))
    gh(
      [
        "api",
        "--method",
        "PATCH",
        `repos/${repo}/git/refs/heads/${branch}`,
        "--input",
        "-",
      ],
      JSON.stringify({ sha: mainSha, force: true }),
    );
  else
    gh(
      ["api", "--method", "POST", `repos/${repo}/git/refs`, "--input", "-"],
      JSON.stringify({ ref: `refs/heads/${branch}`, sha: mainSha }),
    );
  const oid = committedOid(
    JSON.parse(
      gh(
        ["api", "graphql", "--input", "-"],
        JSON.stringify({
          query: MUTATION,
          variables: {
            input: {
              branch: { repositoryNameWithOwner: repo, branchName: branch },
              expectedHeadOid: mainSha,
              message: { headline: `chore: adapt Maestro to apm ${version}` },
              fileChanges: changes,
            },
          },
        }),
      ),
    ),
  );
  const body = pullBody({
    version,
    summary: existsSync(summaryPath)
      ? readFileSync(summaryPath, "utf8")
      : "The agent wrote no summary.",
    evidence,
    runUrl: required("RUN_URL"),
    bump: Number(required("BUMP")),
  });
  const pull = shaped(
    CreatedPull,
    JSON.parse(
      gh(
        ["api", "--method", "POST", `repos/${repo}/pulls`, "--input", "-"],
        JSON.stringify({
          title: `chore: adapt Maestro to apm ${version}`,
          head: branch,
          base: "main",
          body,
        }),
      ),
    ),
    "pull request",
  );
  gh(
    [
      "api",
      "--method",
      "POST",
      `repos/${repo}/issues/${pull.number}/assignees`,
      "--input",
      "-",
    ],
    JSON.stringify({ assignees: [required("OPERATOR")] }),
  );
  console.log(`apm agent: committed ${oid}, opened #${pull.number}`);
  output({ branch });
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [mode, ...rest] = process.argv.slice(2);
  if (mode === "find" && rest.length === 0) find();
  else if (mode === "issues" && rest.length === 1) issues(...rest);
  else if (mode === "prepare" && rest.length === 4) prepare(...rest);
  else if (mode === "brief" && rest.length === 1)
    process.stdout.write(briefFor(readFileSync(rest[0], "utf8"), process.env));
  else if (mode === "open" && rest.length === 3) open(...rest);
  else {
    console.error(
      "usage: apm-adapt.mjs find | issues <issues.md> | prepare <verdict.json> <captures-dir> <work-root> <evidence.md> | open <work-root> <summary.md> <captures-dir>",
    );
    process.exit(2);
  }
}
