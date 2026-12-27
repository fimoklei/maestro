// Named deploy states for a running `pnpm smoke` cockpit, each reached through
// the cockpit's own API and real apm, then read back and checked.
import { execFileSync } from "node:child_process";
import {
  existsSync,
  mkdirSync,
  readFileSync,
  realpathSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { join, posix, sep } from "node:path";
import {
  buildFixtureHarness,
  FIXTURE_ORIGIN,
  FIXTURE_PACKAGE,
  FIXTURE_RELEASES,
  fixtureRedirectEnv,
  publishFixtureRelease,
  pullClone,
  pushUnreleasedChange,
  releasesUpTo,
} from "./fixture-harness.mjs";
import { sandboxHomeEnv } from "./lib/sandbox-home-env.mjs";
import { seedToolPresence } from "./seed-sandbox.mjs";
import { CLOSED_BY_OTHER } from "./smoke-closed-by-other.mjs";
import { readCockpit, readGlobalCockpit } from "./smoke-cockpit-reading.mjs";
import {
  editCopyByHand,
  forgetRecordedFolder,
  forgetRecordedHashes,
  putOlderCopy,
} from "./smoke-copies.mjs";
import { ghPullsPath } from "./smoke-gh.mjs";
import {
  checkHarnessCategories,
  HARNESS_CATEGORIES_SCENARIO,
  HARNESS_CATEGORIES_SUMMARY,
  releaseHarnessCategories,
} from "./smoke-harness-categories.mjs";
import { NO_TOOLS_SCENARIO, seedNoTools } from "./smoke-no-tools.mjs";
import { OWN_PROPOSAL } from "./smoke-own-proposal.mjs";
import {
  mirroredReleases,
  releaseMirrorProblem,
  unprefixedHashes,
} from "./smoke-release-mirror.mjs";
import { whileUnwritable } from "./smoke-unwritable.mjs";

export {
  readCockpit,
  readGlobalCockpit,
  releaseMirrorProblem,
  unprefixedHashes,
};

const [V1_0, V1_1, V2] = FIXTURE_RELEASES;
// Between v1.1.0 and v2.0.0 code-review changes, release-notes goes and
// test-plan arrives; commit-message stays identical.
const AT_V1 = ["code-review", "commit-message", "release-notes"];
const AT_V2 = ["code-review", "commit-message", "test-plan"];

// Each scenario is one consuming repository. `atV1` runs while v1.1.0 is the
// latest release, `atV2` once v2.0.0 is published.
const SCENARIOS = [
  {
    name: "empty",
    summary: "A registered repo with nothing deployed.",
    expect: { status: "Empty" },
  },
  {
    name: "in-sync",
    summary: "Every skill deployed at v2.0.0, the latest release.",
    atV2: (s, repo) => s.deploy(repo, AT_V2),
    expect: { status: "In sync" },
  },
  {
    name: "behind",
    summary:
      "Deployed at v1.1.0 while v2.0.0 is out: one skill changed, one gone, one new.",
    atV1: (s, repo) => s.deploy(repo, AT_V1),
    expect: {
      status: "Behind",
      release: "v1.1.0 → v2.0.0",
      skills: {
        "code-review": "Behind",
        "commit-message": "Up to date",
        "release-notes": "No longer released",
      },
      preview: {
        changed: ["code-review"],
        removed: ["release-notes"],
        newInRelease: ["test-plan"],
      },
    },
  },
  {
    name: "mixed-releases",
    summary: "An Update to v2.0.0 that stopped after one tool's copies moved.",
    atV1: (s, repo) => s.deploy(repo, AT_V1),
    // A deployed folder apm cannot write stops the Update after the other
    // tool's copies moved.
    atV2: (s, repo) =>
      s.whileUnwritable(join(repo, ".agents/skills/code-review"), () =>
        s.update(repo),
      ),
    expect: { status: "Update incomplete", notice: "Update incomplete" },
  },
  {
    name: "local-edits",
    summary: "Deployed at v2.0.0, then code-review edited by hand.",
    atV2: async (s, repo) => {
      await s.deploy(repo, AT_V2);
      editByHand(repo, "code-review");
    },
    expect: {
      status: "Local edits",
      skills: { "code-review": "Local edits" },
    },
  },
  {
    name: "edits-in-harness",
    summary:
      "Deployed at v2.0.0, then test-plan edited by hand and imported into the Harness.",
    // test-plan, because no other scenario edits it: the Working harness is shared.
    atV2: async (s, repo) => {
      await s.deploy(repo, AT_V2);
      editByHand(repo, "test-plan");
    },
    afterAllDeploys: (s, repo) => s.importLocalEdits(repo, ["test-plan"]),
    expect: {
      status: "Edits in your clone",
      skills: { "test-plan": "Edits in your clone" },
    },
  },
  {
    name: "deploy-again",
    summary:
      "Only code-review deployed and edited, so deploying commit-message offers Deploy again.",
    // A deploy that adds commit-message meets the edited code-review copy, so
    // the bulk deploy Report offers Deploy commit-message again.
    atV2: async (s, repo) => {
      await s.deploy(repo, ["code-review"]);
      editByHand(repo, "code-review");
    },
    expect: {
      status: "Local edits",
      skills: { "code-review": "Local edits" },
    },
  },
  {
    name: "unverified",
    summary:
      "In sync, but commit-message has no recorded hashes to check its copies against.",
    atV2: async (s, repo) => {
      await s.deploy(repo, AT_V2);
      forgetRecordedHashes(join(repo, "apm.lock.yaml"), "commit-message");
    },
    expect: { status: "In sync", skills: { "commit-message": "Unverified" } },
  },
  {
    name: "hand-made-skill-folder",
    summary:
      "In sync, but the record no longer lists commit-message's .agents folder, so it reads as one Maestro didn't create.",
    atV2: async (s, repo) => {
      await s.deploy(repo, AT_V2);
      forgetRecordedFolder(repo, ".agents/skills/commit-message");
    },
    expect: {
      status: "In sync",
      skills: { "commit-message": "Hand-made skill folder" },
    },
  },
  {
    name: "pinned-per-skill",
    summary:
      "Each skill installed by apm as its own dependency, at different releases.",
    // The cockpit no longer deploys one dependency per skill, so apm does it.
    atV1: (s, repo) => {
      s.installSkillDependency(repo, "code-review", V1_0);
      s.installSkillDependency(repo, "commit-message", V1_1);
    },
    expect: { status: "Pinned per skill" },
  },
  {
    name: "unfinished-operation",
    summary: "A deploy that stopped halfway, so its record stays.",
    atV2: async (s, repo) => {
      await s.deploy(repo, ["code-review"]);
      await s.whileUnwritable(join(repo, ".agents/skills"), () =>
        s.deploy(repo, ["commit-message"], { expectRefusal: true }),
      );
    },
    expect: { status: "Deploy incomplete", notice: "Deploy incomplete" },
  },
  {
    name: "import-edits",
    summary:
      "Two skills edited by hand on a v1.1.0 deploy; only code-review changed in v2.0.0.",
    // Both edited on a v1.1.0 deploy; only code-review moved in v2.0.0. Also
    // behind, so Update target shows its consent rows.
    atV1: (s, repo) => s.deploy(repo, AT_V1),
    atV2: (_s, repo) => {
      editByHand(repo, "code-review");
      editByHand(repo, "commit-message");
    },
    expect: {
      status: "Local edits",
      imports: {
        "code-review": "Undoes newer Harness changes",
        "commit-message": "Can be imported",
      },
    },
  },
  {
    name: "unreadable",
    summary: "An apm.lock.yaml that does not parse.",
    atV2: (_s, repo) =>
      writeFileSync(join(repo, "apm.lock.yaml"), "dependencies: [\n"),
    expect: { status: "Couldn't read this repository's deploy-state." },
  },
];

const GLOBAL_SCENARIO = {
  name: "global-folders",
  summary:
    "Global at v1.1.0 while v2.0.0 is out; its folders hold local edits, a missing copy and a v1.0.0 copy.",
  atV1: async (s, { home, fixtureDir }) => {
    await s.deploy(null, AT_V1);
    for (const folder of [".claude/skills", ".agents/skills"])
      editCopyByHand(join(home, folder, "code-review"));
    rmSync(join(home, ".agents/skills/release-notes"), { recursive: true });
    putOlderCopy({
      root: home,
      lockfilePath: join(home, ".apm", "apm.lock.yaml"),
      releaseTree: join(fixtureDir, V1_0),
      copyDir: ".claude/skills",
      skill: "commit-message",
    });
  },
  expect: {
    status: "Local edits",
    release: "v1.1.0 → v2.0.0",
    folders: {
      "~/.claude/skills": {
        word: "Local edits",
        counts: { missing: 0, notUpdated: 1, localEdits: 1 },
      },
      "~/.agents/skills": {
        word: "Local edits",
        counts: { missing: 1, notUpdated: 0, localEdits: 1 },
      },
    },
  },
};

// Seed the Harness itself, not a consuming repository: one restorable Deletion
// in Pending proposal and one unreleased Edit to release. No import scenario
// edits DELETED_LOCALLY, whose copies would read as another Harness's, and
// import-edits' unmoved skill is never UNRELEASED.
const HARNESS_SCENARIO = "harness-outcomes";
const DELETED_LOCALLY = "test-plan";
const UNRELEASED = "code-review";
// One of the fixture Harness's prompts sorted into a category.
const PROMPT_CATEGORY = { prompt: "plan-feature", category: "Planning" };
// Leaves the Harness unreachable until the next `pnpm smoke` run.
const OFFLINE_SCENARIO = "harness-offline";
const EMPTY_HARNESS_SCENARIO = "harness-empty";
// Port 1 refuses every connection, so git reports "Failed to connect".
const UNREACHABLE_ORIGIN = "http://127.0.0.1:1/";
const PULL_REQUEST_SCENARIOS = [CLOSED_BY_OTHER, OWN_PROPOSAL];

/** Every scenario `--scenario` seeds, with one line saying what it seeds. */
export const SCENARIO_CATALOG = [
  ...SCENARIOS.map(({ name, summary }) => ({ name, summary })),
  { name: GLOBAL_SCENARIO.name, summary: GLOBAL_SCENARIO.summary },
  {
    name: HARNESS_SCENARIO,
    summary:
      "The Harness itself: one restorable deletion and one unreleased edit.",
  },
  {
    name: OFFLINE_SCENARIO,
    summary: "The Harness remote stops answering until the next `pnpm smoke`.",
  },
  {
    name: EMPTY_HARNESS_SCENARIO,
    summary:
      "The Harness at its latest release with nothing pending, so it shows No changes yet.",
  },
  {
    name: NO_TOOLS_SCENARIO,
    summary:
      "No tool's marker file in the sandbox home and no repository but the other named scenarios': Global detects no tool, and alone it shows No targets yet.",
  },
  { name: HARNESS_CATEGORIES_SCENARIO, summary: HARNESS_CATEGORIES_SUMMARY },
  ...PULL_REQUEST_SCENARIOS.map(({ name, summary }) => ({ name, summary })),
];

export const SCENARIO_NAMES = SCENARIO_CATALOG.map(({ name }) => name);

function editByHand(repo, skill) {
  editCopyByHand(join(repo, ".claude/skills", skill));
}

/** The scenario names `--scenario` asks for, or null when it is absent. */
export function parseScenarioArg(argv) {
  const at = argv.indexOf("--scenario");
  if (at === -1) return null;
  const value = argv[at + 1];
  if (value === undefined || value.startsWith("--"))
    throw new Error(
      `--scenario names a scenario: ${SCENARIO_NAMES.join(", ")}, or all`,
    );
  if (value === "all") return [...SCENARIO_NAMES];
  const names = value.split(",").filter(Boolean);
  for (const name of names) {
    if (!SCENARIO_NAMES.includes(name))
      throw new Error(
        `unknown scenario "${name}"; valid: ${SCENARIO_NAMES.join(", ")}, or all`,
      );
  }
  return [...new Set(names)];
}

/** The fixture release `--release` asks for, or null when it is absent. */
export function parseReleaseArg(argv) {
  const at = argv.indexOf("--release");
  if (at === -1) return null;
  const value = argv[at + 1];
  const valid = FIXTURE_RELEASES.join(", ");
  if (value === undefined || value.startsWith("--"))
    throw new Error(`--release names a fixture release: ${valid}`);
  if (!FIXTURE_RELEASES.includes(value))
    throw new Error(`unknown fixture release "${value}"; valid: ${valid}`);
  return value;
}

const shown = (value) => (value == null ? "none" : `"${value}"`);
const list = (names) => [...names].sort().join(", ") || "none";
const folderShown = (row) =>
  row === undefined
    ? "none"
    : `"${row.word}, ${row.counts.missing} missing, ${row.counts.notUpdated} not updated, ${row.counts.localEdits} with local edits"`;

/** Null when the cockpit shows every fact the scenario declares. */
export function scenarioMismatch(scenario, repoPath, observed) {
  const { expect } = scenario;
  const problems = [];
  for (const key of ["status", "release", "notice"]) {
    if (key in expect && expect[key] !== observed[key])
      problems.push(
        `${key} expected ${shown(expect[key])}, got ${shown(observed[key])}`,
      );
  }
  for (const [name, mark] of Object.entries(expect.skills ?? {})) {
    if (observed.skills[name] !== mark)
      problems.push(
        `${name} expected ${shown(mark)}, got ${shown(observed.skills[name])}`,
      );
  }
  for (const [path, row] of Object.entries(expect.folders ?? {})) {
    const actual = folderShown(observed.folders?.[path]);
    if (actual !== folderShown(row))
      problems.push(
        `Global folder ${path} expected ${folderShown(row)}, got ${actual}`,
      );
  }
  for (const [name, group] of Object.entries(expect.imports ?? {})) {
    if (observed.imports?.[name] !== group)
      problems.push(
        `Import local edits groups ${name} under ${shown(observed.imports?.[name])}, expected ${shown(group)}`,
      );
  }
  for (const [section, names] of Object.entries(expect.preview ?? {})) {
    const actual = observed.preview?.[section] ?? [];
    if (list(actual) !== list(names))
      problems.push(
        `Update preview ${section} expected [${list(names)}], got [${list(actual)}]`,
      );
  }
  return problems.length === 0
    ? null
    : `scenario "${scenario.name}" (${repoPath}): ${problems.join("; ")}`;
}

// The row one stage shows for `skill`, or why there is none.
function stageRow(stage, skill) {
  if (stage.outcome !== "read")
    return { missing: `a stage read as "${stage.outcome}"` };
  const row = stage.rows.find(
    (candidate) => candidate.type === "skill" && candidate.name === skill,
  );
  return row ?? { missing: "none" };
}

/** Null when `/api/harness` shows both states the Harness scenario seeds. */
export function harnessMismatch({ releaseState, stages }) {
  const problems = [];
  const deletion = stageRow(stages.proposal, DELETED_LOCALLY);
  if (deletion.change !== "deletion" || !deletion.restorable)
    problems.push(
      `${DELETED_LOCALLY} expected a restorable "deletion" row in the proposal stage, got ${deletion.missing ?? `"${deletion.change}"${deletion.restorable ? "" : ", not restorable"}`}`,
    );
  const edit = stageRow(stages.release, UNRELEASED);
  if (edit.change !== "edit")
    problems.push(
      `${UNRELEASED} expected an "edit" row in the release stage, got ${edit.missing ?? `"${edit.change}"`}`,
    );
  if (releaseState !== "pending-release")
    problems.push(
      `release state expected "pending-release", got ${shown(releaseState)}`,
    );
  return problems.length === 0
    ? null
    : `scenario "${HARNESS_SCENARIO}": ${problems.join("; ")}`;
}

export function harnessEmptyMismatch({ stages }) {
  const problems = Object.entries(stages).flatMap(([name, stage]) => {
    if (stage.outcome !== "read") return [`${name} read as "${stage.outcome}"`];
    const count = stage.rows.length;
    return count === 0
      ? []
      : [`${name} with ${count} ${count === 1 ? "row" : "rows"}`];
  });
  return problems.length === 0
    ? null
    : `scenario "${EMPTY_HARNESS_SCENARIO}": expected every stage empty, got ${problems.join("; ")}`;
}

/** Null when the Harness read found its remote unreachable. */
export function harnessOfflineMismatch({ freshness }) {
  return freshness?.outcome === "offline"
    ? null
    : `scenario "${OFFLINE_SCENARIO}": the Harness read expected "offline", got ${shown(freshness?.outcome)}`;
}

/** Where scenario seeding keeps its trees; a run owns every one of them. */
export function scenarioPaths(sandboxDir) {
  const projects = join(sandboxDir, "home", "Projects");
  return {
    sandboxDir,
    home: join(sandboxDir, "home"),
    work: join(sandboxDir, "fixture-harness-work"),
    bare: join(sandboxDir, "fixture-harness.git"),
    clone: join(projects, "maestro-fixture-harness"),
    repos: join(projects, "scenarios"),
  };
}

const asCockpitPath = (path) => path.split(sep).join(posix.sep);

function makeWritable(dir) {
  if (process.platform !== "win32" && existsSync(dir))
    execFileSync("chmod", ["-R", "u+w", dir], { stdio: "ignore" });
}

// Unregisters every earlier scenario repo, clears its unfinished-operation
// records and deletes it, empties the global target, so nothing of a previous
// run shows.
async function wipe(api, paths) {
  const { repos } = await api.get("/api/registry/repos");
  const scenarioRepos = asCockpitPath(paths.repos);
  for (const { path } of repos ?? []) {
    if (path.startsWith(scenarioRepos))
      await api.del("/api/registry/repos", { path });
  }
  const configPath = join(paths.sandboxDir, "config.json");
  if (existsSync(configPath)) {
    const config = JSON.parse(readFileSync(configPath, "utf8"));
    if (Array.isArray(config.targetOperations)) {
      config.targetOperations = config.targetOperations.filter(
        (record) => !record.key.startsWith(scenarioRepos),
      );
      writeFileSync(configPath, `${JSON.stringify(config, null, 2)}\n`);
    }
  }
  makeWritable(paths.repos);
  rmSync(paths.repos, { recursive: true, force: true });
  rmSync(ghPullsPath(paths.sandboxDir), { force: true });
  // The sandbox's global target.
  for (const path of [
    ".apm/apm.yml",
    ".apm/apm.lock.yaml",
    ".apm/apm_modules",
    ".claude/skills",
    ".agents/skills",
  ])
    rmSync(join(paths.home, path), { recursive: true, force: true });
  seedToolPresence(paths.home);
  rmSync(paths.bare, { recursive: true, force: true });
  rmSync(paths.clone, { recursive: true, force: true });
}

async function refreshAndCheckMirror(api, paths, commits, release) {
  const refreshed = await api.post("/api/harness/refresh", {});
  pullClone(paths.clone);
  const problem = releaseMirrorProblem({
    expected: Object.fromEntries(
      releasesUpTo(release).map((tag) => [tag, commits[tag]]),
    ),
    mirrored: mirroredReleases(paths.clone),
  });
  if (problem !== null)
    throw new Error(
      `${problem} (harness read: ${refreshed?.freshness?.outcome ?? "no outcome"})`,
    );
}

function githubToken() {
  if (process.env.GITHUB_TOKEN) return process.env.GITHUB_TOKEN;
  try {
    return execFileSync("gh", ["auth", "token"], { encoding: "utf8" }).trim();
  } catch {
    return undefined;
  }
}

function seedingSteps(api, paths) {
  const target = (repo) => ({ kind: "repo", repoPath: repo });
  const token = githubToken();
  const apmEnv = {
    ...process.env,
    ...sandboxHomeEnv(paths.home),
    ...fixtureRedirectEnv(paths.bare, process.env),
    ...(token ? { GITHUB_TOKEN: token } : {}),
  };
  return {
    // `repo` null deploys to the global target.
    async deploy(repo, names, { expectRefusal = false } = {}) {
      const report = await api.post("/api/deploy/bulk", {
        names,
        target: repo === null ? { kind: "global" } : target(repo),
      });
      const landed = report.deployed.length === names.length;
      if (landed === expectRefusal)
        throw new Error(
          `deploying ${names.join(", ")} to ${repo ?? "the global target"} ${expectRefusal ? "was expected to stop half-way but landed" : `did not land: ${JSON.stringify({ attention: report.attention, failed: report.failed })}`}`,
        );
    },
    async importLocalEdits(repo, names) {
      const { outcomes } = await api.post("/api/deploy/import-local-edits", {
        target: target(repo),
        names,
        undo: [],
        replace: [],
        selected: [],
      });
      const refused = outcomes.filter((outcome) => outcome.refusal !== null);
      if (refused.length > 0)
        throw new Error(
          `importing ${names.join(", ")} from ${repo} was refused: ${JSON.stringify(refused)}`,
        );
    },
    async update(repo) {
      const { preview } = await api.post("/api/deploy/update/preflight", {
        target: target(repo),
      });
      const { status } = await api.post(
        "/api/deploy/update",
        { target: target(repo), token: preview.token },
        { allowRefusal: true },
      );
      if (status < 300)
        throw new Error(
          `the update of ${repo} was expected to stop half-way but finished`,
        );
    },
    whileUnwritable,
    installSkillDependency(repo, skill, release) {
      execFileSync(
        "apm",
        [
          "install",
          `${FIXTURE_PACKAGE}/.apm/skills/${skill}#${release}`,
          "-t",
          "claude,codex",
        ],
        { cwd: repo, env: apmEnv, stdio: "ignore" },
      );
    },
  };
}

async function observe(api, scenario, repo) {
  const query = `?repo=${encodeURIComponent(repo)}`;
  const target = { kind: "repo", repoPath: repo };
  const state = await api.get(`/api/deploy-state${query}`, {
    allowRefusal: true,
  });
  const drift = await api.get(`/api/drift${query}`);
  const preview = scenario.expect.preview
    ? (await api.post("/api/deploy/update/preflight", { target })).preview
    : undefined;
  const localEdits = scenario.expect.imports
    ? (await api.post("/api/deploy/import-local-edits/check", { target }))
        .skills
    : undefined;
  return readCockpit({
    deployState: state.status < 300 ? state.body : null,
    drift,
    ...(preview ? { preview } : {}),
    ...(localEdits ? { localEdits } : {}),
  });
}

async function observeGlobal(api) {
  return readGlobalCockpit({
    deployState: await api.get("/api/deploy-state/global"),
    drift: await api.get("/api/drift/global"),
  });
}

function hashProblem(scenario, where, lockfile) {
  const unprefixed = existsSync(lockfile)
    ? unprefixedHashes(readFileSync(lockfile, "utf8"))
    : [];
  return unprefixed.length === 0
    ? null
    : `scenario "${scenario}" (${where}): recorded hashes without the sha256: prefix: ${unprefixed.join(", ")}`;
}

/**
 * Wipes earlier scenario repos, builds the fixture Harness, connects it and
 * seeds each named scenario; returns one mismatch message per failing check.
 */
export async function seedScenarios({ api, sandboxDir, fixtureDir, names }) {
  const paths = scenarioPaths(realpathSync(sandboxDir));
  await wipe(api, paths);

  const commits = buildFixtureHarness({ fixtureDir, workDir: paths.work });
  if (names.includes(HARNESS_CATEGORIES_SCENARIO))
    commits[V2] = releaseHarnessCategories(paths.work);
  publishFixtureRelease({
    workDir: paths.work,
    bareDir: paths.bare,
    release: V1_1,
  });
  execFileSync("git", ["clone", "-q", paths.bare, paths.clone]);
  execFileSync("git", [
    "-C",
    paths.clone,
    "remote",
    "set-url",
    "origin",
    FIXTURE_ORIGIN,
  ]);
  await api.post("/api/inventory/connect", { path: paths.clone });
  await refreshAndCheckMirror(api, paths, commits, V1_1);
  // A category lives in Maestro's config, never in the Harness.
  await api.post(
    "/api/categories",
    { name: PROMPT_CATEGORY.category },
    { allowRefusal: true },
  );
  await api.post("/api/categories/assign", {
    items: [{ type: "prompt", name: PROMPT_CATEGORY.prompt }],
    category: PROMPT_CATEGORY.category,
  });

  const scenarios = SCENARIOS.filter((scenario) =>
    names.includes(scenario.name),
  );
  const repoOf = (scenario) => asCockpitPath(join(paths.repos, scenario.name));
  for (const scenario of scenarios) {
    mkdirSync(repoOf(scenario), { recursive: true });
    execFileSync("git", ["init", "-q", repoOf(scenario)]);
    await api.post("/api/registry/repos", { path: repoOf(scenario) });
  }

  const steps = seedingSteps(api, paths);
  for (const scenario of scenarios)
    await scenario.atV1?.(steps, repoOf(scenario));
  const seedsGlobal = names.includes(GLOBAL_SCENARIO.name);
  if (seedsGlobal)
    await GLOBAL_SCENARIO.atV1(steps, { home: paths.home, fixtureDir });

  publishFixtureRelease({
    workDir: paths.work,
    bareDir: paths.bare,
    release: V2,
  });
  await refreshAndCheckMirror(api, paths, commits, V2);
  for (const scenario of scenarios)
    await scenario.atV2?.(steps, repoOf(scenario));
  for (const scenario of scenarios)
    await scenario.afterAllDeploys?.(steps, repoOf(scenario));

  const problems = [];
  for (const scenario of scenarios) {
    const repo = repoOf(scenario);
    const unprefixed = hashProblem(
      scenario.name,
      repo,
      join(repo, "apm.lock.yaml"),
    );
    if (unprefixed !== null) problems.push(unprefixed);
    const mismatch = scenarioMismatch(
      scenario,
      repo,
      await observe(api, scenario, repo),
    );
    if (mismatch !== null) problems.push(mismatch);
  }
  if (seedsGlobal) {
    for (const problem of [
      hashProblem(
        GLOBAL_SCENARIO.name,
        "Global",
        join(paths.home, ".apm", "apm.lock.yaml"),
      ),
      scenarioMismatch(GLOBAL_SCENARIO, "Global", await observeGlobal(api)),
    ])
      if (problem !== null) problems.push(problem);
  }
  if (names.includes(HARNESS_CATEGORIES_SCENARIO))
    problems.push(...(await checkHarnessCategories(api)));
  const seeded = scenarios.map(repoOf);
  if (seedsGlobal) seeded.push(paths.home);
  const harnessScenarios = [
    HARNESS_SCENARIO,
    OFFLINE_SCENARIO,
    EMPTY_HARNESS_SCENARIO,
    ...PULL_REQUEST_SCENARIOS.map(({ name }) => name),
  ];
  if (names.some((name) => harnessScenarios.includes(name)))
    seeded.push(paths.clone);
  if (names.includes(NO_TOOLS_SCENARIO)) {
    const mismatch = await seedNoTools(api, {
      home: paths.home,
      keptRepos: scenarios.map(repoOf),
    });
    if (mismatch !== null) problems.push(mismatch);
  }
  if (names.includes(EMPTY_HARNESS_SCENARIO)) {
    const mismatch = harnessEmptyMismatch(
      await api.post("/api/harness/refresh", {}),
    );
    if (mismatch !== null) problems.push(mismatch);
  }
  // Last, so no deploy reading is taken against the changed Harness.
  if (names.includes(HARNESS_SCENARIO)) {
    pushUnreleasedChange({
      workDir: paths.work,
      bareDir: paths.bare,
      skill: UNRELEASED,
    });
    rmSync(join(paths.clone, ".apm", "skills", DELETED_LOCALLY), {
      recursive: true,
    });
    const mismatch = harnessMismatch(
      await api.post("/api/harness/refresh", {}),
    );
    if (mismatch !== null) problems.push(mismatch);
  }
  for (const { name, seed } of PULL_REQUEST_SCENARIOS) {
    if (!names.includes(name)) continue;
    const mismatch = await seed(api, paths);
    if (mismatch !== null) problems.push(mismatch);
  }
  // After every other Harness read: from here on no fetch of the clone
  // answers. The clone's own redirect names the full origin, so it outmatches
  // the shorter one the cockpit's environment carries; apm never reads it.
  if (names.includes(OFFLINE_SCENARIO)) {
    execFileSync("git", [
      "-C",
      paths.clone,
      "config",
      `url.${UNREACHABLE_ORIGIN}.insteadOf`,
      FIXTURE_ORIGIN,
    ]);
    const mismatch = harnessOfflineMismatch(
      await api.post("/api/harness/refresh", {}),
    );
    if (mismatch !== null) problems.push(mismatch);
  }
  return { repos: seeded, problems };
}

/**
 * Moves the seeded fixture Harness to `release`, forward or back, and checks
 * that the cockpit's fetch mirrors exactly the releases up to it.
 */
export async function publishRelease({ api, sandboxDir, release }) {
  const paths = scenarioPaths(realpathSync(sandboxDir));
  if (!existsSync(paths.work) || !existsSync(paths.clone))
    throw new Error(
      "no fixture Harness to move yet: seed one first with `pnpm smoke:ready --scenario <name>`",
    );
  const commits = Object.fromEntries(
    releasesUpTo(release).map((tag) => [
      tag,
      execFileSync("git", ["-C", paths.work, "rev-parse", `${tag}^{commit}`], {
        encoding: "utf8",
      }).trim(),
    ]),
  );
  publishFixtureRelease({ workDir: paths.work, bareDir: paths.bare, release });
  await refreshAndCheckMirror(api, paths, commits, release);
  return paths.clone;
}
