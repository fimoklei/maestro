// Dev launcher: one Maestro per worktree, on its own pair of ports. With
// --smoke, an ephemeral sandbox that never touches the real home; with --stop,
// it only stops this worktree's running stack.
import { execFileSync, spawn } from "node:child_process";
import {
  existsSync,
  mkdirSync,
  readFileSync,
  realpathSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { homedir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { cockpitPorts, cockpitUrls } from "./cockpit-ports.mjs";
import { PID_FILE } from "./dev-stacks.mjs";
import { fixtureRedirectEnv } from "./fixture-harness.mjs";
import { unknownOptions } from "./lib/dev-options.mjs";
import { pnpmHomeEnv } from "./lib/pnpm-home.mjs";
import { sandboxHomeEnv } from "./lib/sandbox-home-env.mjs";
import {
  noteWindowsRun,
  stopNotedWindowsRun,
  windowsPortHolders,
} from "./lib/windows-dev-run.mjs";
import {
  describeForeignHolders,
  describeHeldPorts,
  findPortHolders,
  listWorktrees,
  partitionHolders,
  processWorktree,
} from "./port-holders.mjs";
import {
  inventorySourceFor,
  processStartOf,
  seedSandbox,
  writeSmokeMarker,
} from "./seed-sandbox.mjs";
import { guardGhWrites } from "./smoke-gh-guard.mjs";
import { mirrorHarness } from "./smoke-harness-mirror.mjs";
import { guardGitPushes } from "./smoke-push-guard.mjs";
import { scenarioPaths } from "./smoke-scenarios.mjs";

const unknown = unknownOptions(process.argv.slice(2));
if (unknown.length > 0) {
  console.error(
    `[dev] unknown option: ${unknown.join(", ")}. Run \`pnpm dev\`, \`pnpm smoke\` or \`pnpm smoke:stop\` without options; \`pnpm smoke:ready --list\` names the scenarios.`,
  );
  process.exit(1);
}

const repoRoot = join(dirname(fileURLToPath(import.meta.url)), "..");
const pidFile = join(repoRoot, PID_FILE);
const ports = cockpitPorts();
const cockpitPortList = [ports.server, ports.web];
const smoke = process.argv.includes("--smoke");
const stop = process.argv.includes("--stop");
// Windows lacks `lsof`, `ps` and process groups.
const posix = process.platform !== "win32";

// A shell that never loaded nvm hands us the system node, and the failure lands
// far downstream (pnpm, vite) as something that looks unrelated.
const requiredMajor = Number(
  /\d+/.exec(
    JSON.parse(readFileSync(join(repoRoot, "package.json"), "utf8")).engines
      .node,
  )[0],
);
if (Number(process.versions.node.split(".")[0]) < requiredMajor) {
  console.error(
    `[dev] needs node >=${requiredMajor}, got ${process.versions.node} — run \`nvm use\` in this shell`,
  );
  process.exit(1);
}

function isAlive(pid) {
  try {
    process.kill(pid, 0);
    return true;
  } catch {
    return false;
  }
}

// A negative pid is a process group.
function killRun(pid, signal) {
  try {
    process.kill(-pid, signal);
  } catch {
    // group already gone, or pid was never a group leader
  }
}

function sleep(ms) {
  Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);
}

if (!posix) replaceWindowsRun();

function replaceWindowsRun() {
  const outcome = stopNotedWindowsRun(pidFile);
  if (outcome === "stopped")
    console.log("[dev] stopped this worktree's dev/smoke stack");
  if (outcome === "unknown" || outcome === "still-running") {
    console.error(
      outcome === "unknown"
        ? "[dev] Windows did not list its processes, so nothing was stopped"
        : "[dev] a process of this worktree's dev/smoke stack is still running",
    );
    process.exit(1);
  }

  const held = describeHeldPorts(windowsPortHolders(cockpitPortList));
  if (stop) {
    if (outcome === "not-running")
      console.log(
        "[dev] nothing to stop: no dev or smoke stack runs in this worktree",
      );
    if (held !== null)
      console.warn(
        "[dev] a program this worktree did not start holds a cockpit port — leaving it alone",
      );
    process.exit(0);
  }
  if (held !== null) {
    console.error(held);
    process.exit(1);
  }
}

// Steps 1-4 use `lsof`, `ps` and process groups, so they run only on POSIX.
if (posix) {
  // Resolved, or a symlinked checkout reads its own previous run as a sibling's
  // and this launcher refuses to start for good.
  const attribution = {
    self: realpathSync(repoRoot),
    worktrees: listWorktrees(repoRoot),
  };

  // 1. Kill the previous dev launcher's process group (pidfile = "the note"),
  // but only once the process proves it is ours: a pidfile left by a run that
  // died without cleanup can name a pid the OS has since handed to someone else.
  let stoppedSomething = false;
  if (existsSync(pidFile)) {
    const previous = Number(readFileSync(pidFile, "utf8").trim());
    if (Number.isInteger(previous) && previous > 0 && isAlive(previous)) {
      if (processWorktree(previous, attribution) === attribution.self) {
        console.log(`[dev] stopping this worktree's dev run (pid ${previous})`);
        killRun(previous, "SIGTERM");
        for (let waited = 0; isAlive(previous) && waited < 5_000; waited += 100)
          sleep(100);
        if (isAlive(previous)) killRun(previous, "SIGKILL");
        stoppedSomething = true;
      } else {
        console.warn(
          `[dev] stale pidfile: pid ${previous} is not this worktree's dev run — leaving it alone`,
        );
      }
    }
    rmSync(pidFile, { force: true });
  }

  // 2. Refuse every holder but this worktree's own; a stop leaves them be.
  const { foreign, evictable } = partitionHolders(
    findPortHolders(cockpitPortList),
    attribution,
  );
  const foreignRefusal = describeForeignHolders(foreign);
  if (foreignRefusal !== null && !stop) {
    console.error(foreignRefusal);
    process.exit(1);
  }

  // 3. Fallback: free this worktree's own previous instance.
  let freedSomething = false;
  for (const { port, pid } of evictable) {
    // A lookup that could not answer names no pid here; step 4 refuses on it.
    if (pid === null) continue;
    try {
      process.kill(pid, "SIGKILL");
      console.log(`[dev] freeing port ${port} (pid ${pid})`);
      freedSomething = true;
    } catch {
      // already gone
    }
  }
  if (freedSomething) {
    sleep(300); // let the OS release the sockets before we rebind
  }

  if (stop) {
    console.log(
      stoppedSomething || freedSomething
        ? "[dev] stopped this worktree's dev/smoke stack"
        : "[dev] nothing to stop: no dev or smoke stack runs in this worktree",
    );
    process.exit(0);
  }

  // 4. Refuse when a holder survived the kill, or the cockpit's URL would reach it.
  const stillHeld = describeHeldPorts(findPortHolders(cockpitPortList));
  if (stillHeld !== null) {
    console.error(stillHeld);
    process.exit(1);
  }
}

// 5. Start server + web, as one detached group on POSIX.
const env = { ...process.env };
const sandbox = join(repoRoot, ".maestro-sandbox");

env.PORT = String(ports.server);
env.WEB_PORT = String(ports.web);

function wipeSandbox() {
  rmSync(sandbox, { recursive: true, force: true, maxRetries: 10 });
}

function guardWrites() {
  try {
    if (guardGhWrites(env, { sandboxDir: sandbox }))
      console.log("[smoke] gh pull-request writes stop in the sandbox");
    guardGitPushes(env, { sandboxDir: sandbox });
    console.log("[smoke] git pushes stop in the sandbox");
  } catch (failure) {
    console.error(`[smoke] refusing to start: ${failure.message}`);
    wipeSandbox();
    process.exit(1);
  }
}

if (smoke) {
  // Wipe any sandbox a crashed run left, so smoke starts unconfigured.
  wipeSandbox();

  env.MAESTRO_HOME = sandbox;
  // apm reads its global location from HOME, on Windows USERPROFILE, so
  // redirect both, or a global deploy writes into the real ~/.apm.
  Object.assign(env, sandboxHomeEnv(join(sandbox, "home")));
  mkdirSync(env.HOME, { recursive: true });
  console.log(
    `[smoke] MAESTRO_HOME=${env.MAESTRO_HOME} HOME=${env.HOME} (isolated from real data)`,
  );

  Object.assign(
    env,
    pnpmHomeEnv({
      platform: process.platform,
      env: process.env,
      home: homedir(),
    }),
  );

  // Smoke screenshots are evidence; the feedback toolbar would sit in them.
  env.VITE_AGENTATION = "0";

  // Dev tooling only: the product never bridges credentials to apm. gh's token
  // survives the HOME redirect; seedSandbox writes it for git.
  const UNAUTHENTICATED =
    "[smoke] gh not authenticated — connect/register/UI work, but the harness strip stays on 'Read failed' and a real deploy will fail";
  let githubToken;
  try {
    const token = execFileSync("gh", ["auth", "token"], {
      encoding: "utf8",
    }).trim();
    if (token) {
      githubToken = token;
      env.GITHUB_TOKEN = token;
      console.log("[smoke] bridged GITHUB_TOKEN from gh auth token");
    } else {
      console.warn(UNAUTHENTICATED);
    }
  } catch {
    console.warn(UNAUTHENTICATED);
  }

  // apm blanks GIT_CONFIG_GLOBAL, so only this channel sends its fetches of
  // the scenarios' fixture Harness to the local copy `--scenario` builds.
  Object.assign(env, fixtureRedirectEnv(scenarioPaths(sandbox).bare, env));

  guardWrites();

  // Nothing is pre-registered: connect and registration stay UI steps to exercise.
  const seeded = seedSandbox({
    home: env.HOME,
    inventorySource: inventorySourceFor(process.env, homedir()),
    githubToken,
  });
  for (const warning of seeded.warnings) {
    console.warn(`[smoke] ${warning}`);
  }
  if (seeded.inventory) {
    const mirror = mirrorHarness({
      clone: seeded.inventory,
      bareDir: join(sandbox, "harness-origin.git"),
      env,
    });
    if (mirror !== null) Object.assign(env, mirror.env);
    if (mirror?.warning) console.warn(`[smoke] ${mirror.warning}`);
    console.log(`[smoke] seeded inventory clone at ${seeded.inventory}`);
  }
  console.log(
    `[smoke] seeded ${seeded.candidates.length} candidate repos under ${env.HOME}`,
  );
}

// Append-only, or pnpm's dynamic reporter redraws the two dev servers' lines.
// pnpm is a .cmd shim on Windows; spawn can't launch that without a shell.
const child = spawn(
  "pnpm",
  [
    "--parallel",
    "--reporter=append-only",
    "--filter",
    "@maestro/server",
    "--filter",
    "@maestro/web",
    "run",
    "dev",
  ],
  {
    cwd: repoRoot,
    stdio: "inherit",
    detached: posix,
    env,
    shell: process.platform === "win32",
  },
);

const startedAt = smoke || !posix ? processStartOf(child.pid) : null;

// The pidfile is the note step 1 reads.
if (posix) writeFileSync(pidFile, String(child.pid));
else
  noteWindowsRun(pidFile, {
    pid: child.pid,
    startedAt,
    launcherPid: process.pid,
  });

const urls = cockpitUrls(ports);
console.log(
  `[dev] this worktree's cockpit: ${urls.web} (api ${urls.api}) — \`pnpm cockpit:url\` prints it again`,
);

// `pnpm smoke:ready` compares against this pid: answering on the ports is not proof.
if (smoke)
  writeSmokeMarker(sandbox, {
    launcherPid: child.pid,
    startedAt,
  });

function teardownSandbox() {
  if (!smoke) return;
  // Never `apm uninstall -g`: it deletes beyond its lockfile. HOME points into
  // the sandbox, so this wipe cannot touch the real home.
  wipeSandbox();
}

function shutdown() {
  if (posix) killRun(child.pid, "SIGTERM");
  else stopNotedWindowsRun(pidFile);
  rmSync(pidFile, { force: true });
  teardownSandbox();
  process.exit(0);
}

process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);
child.on("exit", (code) => {
  rmSync(pidFile, { force: true });
  teardownSandbox();
  process.exit(code ?? 0);
});
