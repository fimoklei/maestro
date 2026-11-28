// Checks Node, pnpm and apm, prints each gap with the command that closes it,
// then installs and hands off to `pnpm dev`. Never installs a tool itself (#718).
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

function apmInstallLine(platform) {
  return platform === "win32"
    ? "irm https://aka.ms/apm-windows | iex"
    : "curl -sSL https://aka.ms/apm-unix | sh";
}

function commandVersion(run, cmd) {
  try {
    return run(cmd, ["--version"]).trim();
  } catch {
    return null;
  }
}

/** The apm CLI's version out of its banner line ("... version 0.39.1"). */
function apmVersionNumber(banner) {
  return /version (\d+\.\d+\.\d+)/.exec(banner)?.[1] ?? banner;
}

function readApmRange(repoRoot) {
  const range = JSON.parse(
    readFileSync(join(repoRoot, "apm-range.json"), "utf8"),
  );
  for (const key of ["floor", "ceiling"]) {
    if (!/^\d+\.\d+\.\d+$/.test(range[key])) {
      throw new Error(`apm-range.json: "${key}" is not a version number`);
    }
  }
  return { floor: range.floor, ceiling: range.ceiling };
}

function compareVersions(left, right) {
  const a = left.split(".").map(Number);
  const b = right.split(".").map(Number);
  for (let i = 0; i < 3; i++) {
    if (a[i] !== b[i]) return a[i] - b[i];
  }
  return 0;
}

function apmRangeWarning(apmVersion, { floor, ceiling }) {
  const range = `${floor} to ${ceiling}`;
  if (compareVersions(apmVersion, floor) < 0) {
    return `apm ${apmVersion} found; it is older than the supported range ${range} — continuing anyway`;
  }
  if (compareVersions(apmVersion, ceiling) > 0) {
    return `apm ${apmVersion} found; it is newer than the supported range ${range} and not yet tested — continuing anyway`;
  }
  return null;
}

/** Every prerequisite gap with the command that closes it, plus an apm-version warning. */
export function checkPrerequisites({
  nodeVersion,
  requiredMajor,
  platform,
  apmRange,
  run,
}) {
  const gaps = [];

  const nodeMajor = Number(/\d+/.exec(nodeVersion)?.[0]);
  if (!(nodeMajor >= requiredMajor)) {
    gaps.push({
      tool: "Node",
      fix: `Install Node ${requiredMajor} or newer from https://nodejs.org/ (found ${nodeVersion})`,
    });
  }

  if (commandVersion(run, "pnpm") === null) {
    gaps.push({ tool: "pnpm", fix: "Run `corepack enable`" });
  }

  const apmBanner = commandVersion(run, "apm");
  let apmWarning = null;
  if (apmBanner === null) {
    gaps.push({ tool: "apm", fix: `Run \`${apmInstallLine(platform)}\`` });
  } else {
    apmWarning = apmRangeWarning(apmVersionNumber(apmBanner), apmRange);
  }

  return { gaps, apmWarning };
}

export function formatGaps(gaps) {
  return [
    "[bootstrap] cannot start — fix these first:",
    ...gaps.map((gap) => `  - ${gap.tool}: ${gap.fix}`),
  ].join("\n");
}

// pnpm (and apm's own shim, where installed via npm) are .cmd files on
// Windows; execFileSync/spawn can't launch those without a shell.
const NEEDS_SHELL_ON_WINDOWS = process.platform === "win32";

function realRun(cmd, args) {
  return execFileSync(cmd, args, {
    encoding: "utf8",
    shell: NEEDS_SHELL_ON_WINDOWS,
  });
}

async function main() {
  const repoRoot = join(dirname(fileURLToPath(import.meta.url)), "..");
  const requiredMajor = Number(
    /\d+/.exec(
      JSON.parse(readFileSync(join(repoRoot, "package.json"), "utf8")).engines
        .node,
    )[0],
  );

  const { gaps, apmWarning } = checkPrerequisites({
    nodeVersion: process.version,
    requiredMajor,
    platform: process.platform,
    apmRange: readApmRange(repoRoot),
    run: realRun,
  });

  if (gaps.length > 0) {
    console.error(formatGaps(gaps));
    process.exit(1);
  }

  if (apmWarning !== null) console.warn(`[bootstrap] ${apmWarning}`);

  if (process.argv.includes("--check")) {
    console.log("[bootstrap] Node, pnpm and apm are ready.");
    return;
  }

  if (!existsSync(join(repoRoot, "node_modules"))) {
    execFileSync("pnpm", ["install"], {
      cwd: repoRoot,
      stdio: "inherit",
      shell: NEEDS_SHELL_ON_WINDOWS,
    });
  }

  execFileSync("pnpm", ["dev"], {
    cwd: repoRoot,
    stdio: "inherit",
    shell: NEEDS_SHELL_ON_WINDOWS,
  });
}

if (process.argv[1] === fileURLToPath(import.meta.url)) await main();
