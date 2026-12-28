import { execFileSync } from "node:child_process";
import { mkdirSync, realpathSync } from "node:fs";
import { homedir } from "node:os";
import { basename, dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { cockpitUrls } from "./cockpit-ports.mjs";
import { runAgentBrowser } from "./lib/agent-browser.mjs";

const SCENARIOS = [
  "behind",
  "in-sync",
  "import-edits",
  "global-folders",
  "harness-outcomes",
  "harness-categories",
];
const THEMES = ["light", "dark"];
const STEP_TRIES = 20;
const POLL_MS = 500;

const button = (name) => ({ role: "button", name, exact: true });
const menuitem = (name, exact = true) => ({ role: "menuitem", name, exact });
const checkbox = (name) => ({ role: "checkbox", name, exact: true });
const gridcell = (name) => ({ role: "gridcell", name, exact: true });

const DEPLOY_STATE = "/";
const SKILLS = "/inventory/skills";
const PROMPTS = "/inventory/prompts";
const HARNESS = "/harness";
const REPOSITORIES = "/repositories";
const CATEGORIES = "/settings/categories";
const HARNESS_LOCATION = "/settings/harness-location";

export const DIALOG_TOUR = [
  {
    dialog: "Deploy-state · Update target",
    path: DEPLOY_STATE,
    steps: [
      button("Actions for …/scenarios/behind"),
      menuitem("Update target"),
    ],
  },
  {
    dialog: "Deploy-state · Update target on Global",
    path: DEPLOY_STATE,
    steps: [button("Actions for Global"), menuitem("Update target")],
  },
  {
    dialog: "Deploy-state · Import local edits",
    path: DEPLOY_STATE,
    steps: [
      button("Actions for …/scenarios/import-edits"),
      menuitem("Import local edits"),
    ],
  },
  {
    dialog: "Deploy-state · Remove skill",
    path: DEPLOY_STATE,
    steps: [
      gridcell("…/scenarios/in-sync"),
      button("Actions for code-review"),
      menuitem("Remove skill"),
    ],
  },
  {
    dialog: "Skills · Deploy skills",
    path: SKILLS,
    steps: [checkbox("Select commit-message"), button("Deploy skills")],
  },
  {
    dialog: "Skills · Remove from all targets",
    path: SKILLS,
    steps: [
      button("Actions for commit-message"),
      menuitem("Remove from all ", false),
    ],
  },
  {
    dialog: "Harness · Import skills",
    path: HARNESS,
    steps: [button("Import"), menuitem("Import skills")],
  },
  {
    dialog: "Harness · Import prompts",
    path: HARNESS,
    steps: [button("Import"), menuitem("Import prompts")],
  },
  {
    dialog: "Harness · Edit prompt",
    path: PROMPTS,
    steps: [button("Actions for bug-report"), menuitem("Edit prompt")],
  },
  {
    dialog: "Harness · Delete skill",
    path: SKILLS,
    steps: [button("Actions for commit-message"), menuitem("Delete skill")],
  },
  {
    dialog: "Harness · Propose changes",
    path: HARNESS,
    steps: [checkbox("Select test-plan skill"), button("Propose changes")],
  },
  {
    dialog: "Harness · Publish release",
    path: HARNESS,
    steps: [button("Create a release")],
  },
  {
    dialog: "Repositories · Register",
    path: REPOSITORIES,
    steps: [button("Register repository")],
  },
  {
    dialog: "Repositories · Unregister",
    path: REPOSITORIES,
    steps: [button("Actions for …/scenarios/behind"), menuitem("Unregister")],
  },
  {
    dialog: "Settings · Add category",
    path: CATEGORIES,
    steps: [button("Add category")],
  },
  {
    dialog: "Settings · Rename category",
    path: CATEGORIES,
    steps: [button("Actions for Planning"), menuitem("Rename category")],
  },
  {
    dialog: "Settings · Delete category",
    path: CATEGORIES,
    steps: [button("Actions for Planning"), menuitem("Delete category")],
  },
  {
    dialog: "Settings · Set Harness location",
    path: HARNESS_LOCATION,
    steps: [button("Change Harness location")],
  },
  {
    dialog: "Settings · Copy Harness categories",
    path: CATEGORIES,
    steps: [button("Copy from Harness")],
  },
  {
    dialog: "Settings · Create pull request",
    path: CATEGORIES,
    steps: [button("Create pull request")],
  },
];

export function tourStops(only) {
  if (only === null) return DIALOG_TOUR;
  const wanted = only.toLowerCase();
  return DIALOG_TOUR.filter(({ dialog }) =>
    dialog.toLowerCase().includes(wanted),
  );
}

export function tourReport(results) {
  const lines = results.map(({ dialog, title, reason }) =>
    reason === undefined
      ? `${dialog}: opened ("${title}")`
      : `${dialog}: not reached (${reason})`,
  );
  const failed = results.some(({ reason }) => reason !== undefined);
  return { lines, exitCode: failed ? 1 : 0 };
}

const OPEN_DIALOG_TITLE = `(() => {
  const dialog = document.querySelector('[role="dialog"]');
  if (dialog === null) return null;
  const id = dialog.getAttribute("aria-labelledby");
  const title = id === null ? null : document.getElementById(id);
  return (title?.textContent ?? dialog.getAttribute("aria-label") ?? "").trim();
})()`;

const slug = (text) =>
  text
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");

function browser(session) {
  return (...args) =>
    runAgentBrowser(["--session", session, ...args], {
      encoding: "utf8",
      stdio: ["ignore", "pipe", "pipe"],
    }).trim();
}

function firstLine(failure) {
  return String(failure.stderr || failure.message)
    .trim()
    .split("\n")[0];
}

function poll(browse, read, wanted) {
  for (let tried = 0; tried < STEP_TRIES; tried++) {
    const value = read();
    if (wanted(value)) return value;
    browse("wait", String(POLL_MS));
  }
  return read();
}

function take(browse, { role, name, exact }) {
  const args = ["find", "role", role, "click", "--name", name];
  if (exact) args.push("--exact");
  let failure = null;
  for (let tried = 0; tried < STEP_TRIES; tried++) {
    try {
      browse(...args);
      return;
    } catch (error) {
      failure = error;
      browse("wait", String(POLL_MS));
    }
  }
  throw new Error(`no ${role} "${name}": ${firstLine(failure)}`);
}

function open(browse, web, { path, steps }) {
  const title = () => JSON.parse(browse("eval", OPEN_DIALOG_TITLE));
  browse("open", `${web}${path}`);
  browse("wait", "--load", "networkidle");
  for (const step of steps) take(browse, step);
  return { opened: poll(browse, title, (value) => value !== null), title };
}

function visit(browse, { web, shots }, { dialog, path, steps }, theme) {
  browse("set", "media", theme);
  const { opened, title } = open(browse, web, { path, steps });
  if (opened === null)
    throw new Error(`no dialog opened after ${steps.at(-1).name}`);
  browse("wait", "--load", "networkidle");
  browse("wait", String(POLL_MS));
  browse("screenshot", join(shots, `${slug(dialog)}-${theme}.png`));
  browse("press", "Escape");
  if (poll(browse, title, (value) => value === null) !== null)
    throw new Error(`"${opened}" opened, but Escape left it open`);
  return opened;
}

function tour(browse, where, stops) {
  return stops.map((stop) => {
    let title = null;
    for (const theme of THEMES) {
      try {
        title = visit(browse, where, stop, theme);
      } catch (failure) {
        return { dialog: stop.dialog, reason: `${theme}: ${failure.message}` };
      }
    }
    return { dialog: stop.dialog, title };
  });
}

function fail(message) {
  console.error(`[smoke:dialogs] ${message}`);
  process.exit(1);
}

function main() {
  const onlyAt = process.argv.indexOf("--only");
  const only = onlyAt === -1 ? null : (process.argv[onlyAt + 1] ?? "");
  const stops = tourStops(only);
  if (stops.length === 0) fail(`no dialog matches --only "${only}"`);
  const repoRoot = realpathSync(
    join(dirname(fileURLToPath(import.meta.url)), ".."),
  );
  try {
    execFileSync(
      process.execPath,
      [
        join(repoRoot, "scripts", "smoke-ready.mjs"),
        "--scenario",
        SCENARIOS.join(","),
      ],
      { stdio: "inherit" },
    );
  } catch {
    fail("seeding stopped; start `pnpm smoke` in the background first");
  }

  const branch = execFileSync(
    "git",
    ["-C", repoRoot, "rev-parse", "--abbrev-ref", "HEAD"],
    { encoding: "utf8" },
  ).trim();
  const shots = join(homedir(), "Pictures", "maestro", branch, "dialogs");
  mkdirSync(shots, { recursive: true });

  const session = `maestro-dialogs-${basename(repoRoot)}`;
  const browse = browser(session);
  const { web } = cockpitUrls();
  try {
    browse("set", "viewport", "1440", "900");
    browse("open", web);
    browse("storage", "local", "clear");
  } catch (failure) {
    fail(`agent-browser failed in session ${session}: ${firstLine(failure)}`);
  }

  const { lines, exitCode } = tourReport(tour(browse, { web, shots }, stops));
  for (const line of lines) console.log(`[smoke:dialogs] ${line}`);
  console.log(`[smoke:dialogs] screenshots in ${shots}`);
  try {
    browse("close");
  } catch {}
  process.exit(exitCode);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) main();
