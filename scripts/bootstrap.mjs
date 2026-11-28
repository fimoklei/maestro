// Checks Node, pnpm and apm, prints each gap with the command that closes it,
// then installs and hands off to `pnpm dev`. Never installs a tool itself (#718).
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

function apmInstallLine(platform, version) {
  if (platform === "win32") {
    const pin = version === null ? "" : `$env:VERSION = 'v${version}'; `;
    return `${pin}irm https://aka.ms/apm-windows | iex`;
  }
  const pin = version === null ? "" : ` -s -- @v${version}`;
  return `curl -sSL https://aka.ms/apm-unix | sh${pin}`;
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

function apmRangeWarning(apmVersion, { floor, ceiling }, platform) {
  const tooOld = compareVersions(apmVersion, floor) < 0;
  const tooNew = compareVersions(apmVersion, ceiling) > 0;
  if (!tooOld && !tooNew) return null;
  const found = tooOld
    ? `apm ${apmVersion} is older than Maestro supports.`
    : `apm ${apmVersion} is newer than Maestro supports and isn't tested with Maestro.`;
  const supported =
    floor === ceiling
      ? `Maestro supports apm ${ceiling}.`
      : `Maestro supports apm ${floor} to ${ceiling} and is tested with ${ceiling}.`;
  const install = `Run \`${apmInstallLine(platform, ceiling)}\` to install apm ${ceiling}.`;
  return `${found} ${supported} ${install} Continuing anyway.`;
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
    gaps.push({
      tool: "apm",
      fix: `Run \`${apmInstallLine(platform, null)}\``,
    });
  } else {
    apmWarning = apmRangeWarning(
      apmVersionNumber(apmBanner),
      apmRange,
      platform,
    );
  }

  return { gaps, apmWarning };
}

export function checkSummary(apmWarning) {
  const state = apmWarning === null ? "ready" : "installed";
  return `[bootstrap] Node, pnpm and apm are ${state}.`;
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
    console.log(checkSummary(apmWarning));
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
