// Fills the smoke sandbox with an inventory clone and a few candidate repos,
// all under the sandbox HOME.
import { execFileSync } from "node:child_process";
import {
  appendFileSync,
  cpSync,
  existsSync,
  mkdirSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { join } from "node:path";
import {
  processTable,
  readWindowsProcesses,
} from "./lib/windows-processes.mjs";

const PROJECTS_DIR = "Projects";
const INVENTORY_DIR = "harness";

// Git repos, a plain directory, and a name with a space: the cases a picked
// path has to survive.
const CANDIDATES = [
  { name: "checkout-service", git: true },
  { name: "design-system", git: true },
  { name: "billing api", git: true },
  { name: "scratch-notes", git: false },
];

// The markers Maestro probes to decide a tool is installed (#131). Config-file
// stand-ins, never the skills dirs a deploy creates, so a deploy leaves them.
const TOOL_MARKERS = [
  ".claude.json",
  ".codex/installation_id",
  ".codex/config.toml",
];

export function removeToolPresence(home) {
  for (const marker of TOOL_MARKERS)
    rmSync(join(home, marker), { force: true });
}

export function removeCodexPresence(home) {
  for (const marker of TOOL_MARKERS)
    if (marker.startsWith(".codex/"))
      rmSync(join(home, marker), { force: true });
}

export function seedToolPresence(home) {
  writeFileSync(join(home, ".claude.json"), "{}\n");
  mkdirSync(join(home, ".codex"), { recursive: true });
  writeFileSync(join(home, ".codex", "config.toml"), "");
}

// Redirecting HOME hides the real ~/.gitconfig and its credential helper.
// Dev tooling only: the product never bridges credentials.
function seedGitCredentials(home, githubToken) {
  writeFileSync(
    join(home, ".git-credentials"),
    `https://x-access-token:${githubToken}@github.com\n`,
  );
  // The empty entry resets the helper list: helpers accumulate, and a
  // system-configured one (macOS ships osxkeychain) would also be asked to
  // store the credential, prompting for a keychain this HOME does not have.
  writeFileSync(
    join(home, ".gitconfig"),
    "[credential]\n\thelper =\n\thelper = store\n",
  );
}

function seedGitIdentity(home, repo) {
  try {
    execFileSync("git", ["var", "GIT_COMMITTER_IDENT"], {
      cwd: repo,
      env: { ...process.env, ...sandboxHomeEnv(home) },
      stdio: "ignore",
    });
  } catch {
    appendFileSync(
      join(home, ".gitconfig"),
      "[user]\n\tname = Maestro smoke\n\temail = smoke@maestro.invalid\n",
    );
  }
}

export const MARKER_FILE = "smoke.json";

/** Records which launcher owns this sandbox; the start time tells a reused pid from the launcher. */
export function writeSmokeMarker(sandboxDir, { launcherPid, startedAt }) {
  writeFileSync(
    join(sandboxDir, MARKER_FILE),
    `${JSON.stringify({ launcherPid, startedAt })}\n`,
  );
}

/** When the process started, as the system prints it; null when it is gone or unreadable. */
export function processStartOf(pid) {
  if (process.platform === "win32")
    return processTable(readWindowsProcesses() ?? []).startOf(pid);
  try {
    const started = execFileSync("ps", ["-o", "lstart=", "-p", String(pid)], {
      encoding: "utf8",
      stdio: ["ignore", "pipe", "ignore"],
    }).trim();
    return started === "" ? null : started;
  } catch {
    return null;
  }
}

/** Where seeding puts what the readiness step needs; `smoke-ready.mjs` reads it here. */
export function seededPaths(home) {
  const projects = join(home, PROJECTS_DIR);
  return {
    inventory: join(projects, INVENTORY_DIR),
    firstRepo: join(projects, CANDIDATES[0].name),
  };
}

export function inventorySourceFor(env, home) {
  const named = env.MAESTRO_SMOKE_INVENTORY?.trim();
  return named ? named : join(home, "harness");
}

export function seedSandbox({ home, inventorySource, githubToken }) {
  const projects = join(home, PROJECTS_DIR);
  mkdirSync(projects, { recursive: true });

  seedToolPresence(home);
  if (githubToken) {
    seedGitCredentials(home, githubToken);
  }

  // Copied whole, .git included: connect refuses a clone whose origin it cannot
  // parse. An unusable source warns and continues.
  const warnings = [];
  let inventory = null;
  if (existsSync(join(inventorySource, ".git"))) {
    inventory = join(projects, INVENTORY_DIR);
    cpSync(inventorySource, inventory, { recursive: true });
  } else {
    warnings.push(
      `no inventory clone at ${inventorySource} — browse and register work, but there is nothing to connect`,
    );
  }

  const candidates = CANDIDATES.map(({ name, git }) => {
    const path = join(projects, name);
    mkdirSync(path, { recursive: true });
    if (git) {
      execFileSync("git", ["init"], { cwd: path, stdio: "ignore" });
    }
    return path;
  });

  seedGitIdentity(home, seededPaths(home).firstRepo);

  return { inventory, candidates, warnings };
}
