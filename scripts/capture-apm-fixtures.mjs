// Re-runs each single-command apm fixture against the installed apm, every
// case in its own sandbox HOME, and compares it with the committed file.
// Writes to .logs/apm-captures/; --write also copies changed captures and marks.
import { execFileSync, spawn } from "node:child_process";
import {
  appendFileSync,
  closeSync,
  copyFileSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  openSync,
  readFileSync,
  realpathSync,
  renameSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

import { checkQuota, waitForReset } from "./github-quota.mjs";
import { sandboxHomeEnv } from "./lib/sandbox-home-env.mjs";

const THROTTLE_LINE = "GitHub API rate limit hit";

/** The capture with the sandbox home written as `/Users/dev`, as committed. */
export function normalizeHome(text, home) {
  return text
    .replaceAll(home, "/Users/dev")
    .replaceAll(home.replaceAll("/", "-"), "-Users-dev");
}

// A fixture with no reader may open with `#` notes and the `$` command line;
// apm's own timings change on every run.
const comparable = (text) => {
  const lines = text
    .replace(/ (in|after) \d+(\.\d+)?s\b/g, " $1 <t>s")
    .split("\n")
    .map((line) => line.trimEnd());
  const start = lines.findIndex((line) => !/^(# |\$ )/.test(line));
  return start === -1 ? "" : lines.slice(start).join("\n").trimEnd();
};

export const sameOutput = (a, b) => comparable(a) === comparable(b);

const MARKS = { same: " ✓=", differs: "", "exit-mismatch": "", new: " ✚" };

export function markRows(readme, verdicts) {
  return readme.replace(/^\| `([^`]+)`(?: ✓=| ✚)? \|/gm, (row, name) =>
    verdicts.has(name) && verdicts.get(name) in MARKS
      ? `| \`${name}\`${MARKS[verdicts.get(name)]} |`
      : row,
  );
}

const EXIT_ROW = /^(\| `([^`]+)`(?: ✓=| ✚)? \|(?:[^|\n]*\|){2} )(\d+)( \|)/gm;

export const recordedExits = (readme) =>
  new Map(
    [...readme.matchAll(EXIT_ROW)].map(([, , name, exit]) => [
      name,
      Number(exit),
    ]),
  );

export const withExits = (readme, exits) =>
  readme.replace(EXIT_ROW, (row, head, name, _exit, tail) =>
    exits.has(name) ? `${head}${exits.get(name)}${tail}` : row,
  );

export function exitChanges(before, after) {
  const was = recordedExits(before);
  return [...recordedExits(after)]
    .filter(([name, to]) => was.has(name) && was.get(name) !== to)
    .map(([name, to]) => ({ name, from: was.get(name), to }));
}

/** How one capture relates to its committed fixture. */
export function verdict({ text, exit, expectedExit, committed }) {
  if (committed === null) return "new";
  if (text.includes(THROTTLE_LINE)) return "throttled";
  if (exit !== expectedExit) return "exit-mismatch";
  return sameOutput(text, committed) ? "same" : "differs";
}

const HARNESS = "fimoklei/maestro-test-harness";
const MISSING = "fimoklei/maestro-test-harness-missing";
const REF = `github.com/${HARNESS}/skills/tdd`;
const REF6 = `github.com/${HARNESS}/.apm/skills/tdd`;
const REF47 = `github.com/${HARNESS}/.apm/skills/47`;
const ROOT = `github.com/${HARNESS}#v0.6.0`;
const SAMPLE = "microsoft/apm-sample-package#v1.0.0";
const claudeWork = (s) => ({ CLAUDE_CONFIG_DIR: join(s.home, ".claude-work") });

const cases = [
  {
    name: "apm-install-ok.txt",
    capture: ["install", `${REF}#v0.5.0`, "-t", "claude"],
  },
  {
    name: "apm-install-no-changes.txt",
    setup: (s) => s.apm(["install", `${REF47}#v0.6.0`, "-t", "claude,codex"]),
    capture: ["install", `${REF47}#v0.6.0`, "-t", "claude,codex"],
    columns: 200,
  },
  {
    name: "apm-install-probes-failed.txt",
    capture: [
      "install",
      `github.com/${MISSING}/skills/tdd#v0.5.0`,
      "-t",
      "claude",
    ],
  },
  {
    name: "apm-install-symlink-refused.txt",
    setup: (s) => {
      mkdirSync(join(s.home, ".claude/skills"), { recursive: true });
      mkdirSync(join(s.home, "linked-tdd"));
      symlinkSync(
        join(s.home, "linked-tdd"),
        join(s.home, ".claude/skills/tdd"),
      );
    },
    cwd: "neutral",
    capture: ["install", `${REF}#v0.5.1`, "-g", "-t", "claude"],
  },
  {
    name: "apm-install-tool-folder-linked-global.txt",
    setup: (s) => {
      mkdirSync(join(s.home, ".claude"));
      mkdirSync(join(s.home, "real-skills"));
      symlinkSync(join(s.home, "real-skills"), join(s.home, ".claude/skills"));
    },
    cwd: "neutral",
    capture: ["install", ROOT, "--skill", "tdd", "-g", "-t", "claude"],
    columns: 200,
  },
  {
    name: "apm-install-tool-folder-linked-repo.txt",
    setup: (s) => {
      mkdirSync(join(s.repo, ".claude"));
      mkdirSync(join(s.home, "real-skills"));
      symlinkSync(join(s.home, "real-skills"), join(s.repo, ".claude/skills"));
    },
    capture: ["install", ROOT, "--skill", "tdd", "-t", "claude,codex"],
    columns: 200,
  },
  {
    name: "apm-uninstall-tool-folder-linked.txt",
    setup: async (s) => {
      await s.apm(["install", ROOT, "--skill", "tdd", "-t", "claude,codex"]);
      renameSync(join(s.repo, ".claude/skills"), join(s.home, "real-skills"));
      symlinkSync(join(s.home, "real-skills"), join(s.repo, ".claude/skills"));
    },
    capture: ["uninstall", ROOT],
    columns: 200,
  },
  {
    name: "apm-install-narrowed.txt",
    setup: async (s) => {
      await s.apm([
        "install",
        ROOT,
        "--skill",
        "47",
        "--skill",
        "tdd",
        "-t",
        "claude,codex",
      ]);
      const manifest = join(s.repo, "apm.yml");
      writeFileSync(
        manifest,
        readFileSync(manifest, "utf8").replace(/\n {8}- tdd\n/, "\n"),
      );
    },
    capture: ["install", ROOT, "--skill", "47", "-t", "claude,codex"],
    columns: 200,
  },
  {
    name: "apm-install-unknown-skill.txt",
    capture: [
      "install",
      ROOT,
      "--skill",
      "47",
      "--skill",
      "no-such-skill",
      "-t",
      "claude,codex",
    ],
    columns: 200,
  },
  {
    name: "apm-install-unmanaged-conflict.txt",
    setup: (s) => {
      mkdirSync(join(s.repo, ".claude/skills/caveman"), { recursive: true });
      writeFileSync(join(s.repo, ".claude/skills/caveman/SKILL.md"), "local\n");
    },
    capture: [
      "install",
      ROOT,
      "--skill",
      "47",
      "--skill",
      "caveman",
      "-t",
      "claude,codex",
    ],
    columns: 200,
  },
  {
    name: "apm-install-unmanaged-conflict-other-tool.txt",
    setup: async (s) => {
      await s.apm([
        "install",
        ROOT,
        "--skill",
        "47",
        "--skill",
        "caveman",
        "-t",
        "claude",
      ]);
      mkdirSync(join(s.repo, ".agents/skills/caveman"), { recursive: true });
      writeFileSync(join(s.repo, ".agents/skills/caveman/SKILL.md"), "local\n");
    },
    capture: [
      "install",
      ROOT,
      "--skill",
      "47",
      "--skill",
      "caveman",
      "-t",
      "claude,codex",
    ],
    columns: 200,
  },
  {
    name: "apm-view-versions.txt",
    capture: ["view", HARNESS, "versions"],
    streams: "out",
  },
  {
    name: "apm-view-auth-failed.txt",
    capture: ["view", MISSING, "versions"],
    streams: "err",
  },
  {
    name: "apm-outdated-could-not-check.txt",
    setup: async (s) => {
      await s.apm(["install", `${REF}#v0.5.0`, "-t", "claude"]);
      for (const name of ["apm.yml", "apm.lock.yaml"]) {
        const path = join(s.repo, name);
        writeFileSync(
          path,
          readFileSync(path, "utf8")
            .replaceAll(HARNESS, MISSING)
            .replace(
              /^( {2}name: )maestro-test-harness$/m,
              "$1maestro-test-harness-missing",
            ),
        );
      }
    },
    capture: ["outdated"],
    columns: 200,
    streams: "out",
  },
  {
    name: "apm-outdated-global.txt",
    cwd: "neutral",
    setup: (s) => s.apm(["install", `${REF}#v0.5.0`, "-g", "-t", "claude"]),
    capture: ["outdated", "-g"],
    columns: 200,
    streams: "out",
  },
  {
    name: "apm-outdated-global-uptodate.txt",
    cwd: "neutral",
    setup: (s) => s.apm(["install", `${REF6}#v0.6.0`, "-g", "-t", "claude"]),
    capture: ["outdated", "-g"],
    columns: 200,
    streams: "out",
  },
  {
    name: "apm-update-noop.txt",
    setup: (s) => s.apm(["install", `${REF}#v0.5.0`, "-t", "claude"]),
    capture: ["update", "-y", "-t", "claude,codex"],
    columns: 120,
  },
  {
    name: "apm-targets-claude.json",
    setup: (s) => mkdirSync(join(s.repo, ".claude")),
    capture: ["targets", "--json"],
    streams: "out",
  },
  // Three uninstalls in one repo, in this order.
  {
    name: "apm-uninstall-dry-run.txt",
    setup: async (s) => {
      await s.apm(["install", `${REF}#v0.5.1`, "-t", "claude,codex"]);
      await s.apm([
        "install",
        `github.com/${HARNESS}/skills/47#v0.5.1`,
        "-t",
        "claude,codex",
      ]);
    },
    capture: ["uninstall", "--dry-run", "-v", `${REF}#v0.5.1`],
    columns: 200,
  },
  {
    name: "apm-uninstall-ok.txt",
    sameSandbox: true,
    capture: ["uninstall", "-v", `${REF}#v0.5.1`],
    columns: 200,
  },
  {
    name: "apm-uninstall-not-found.txt",
    sameSandbox: true,
    capture: ["uninstall", `${REF}#v0.5.1`],
    columns: 200,
  },
  {
    name: "apm-uninstall-retained.txt",
    setup: async (s) => {
      await s.apm(["install", `${REF}#v0.5.1`, "-t", "claude,codex"]);
      appendFileSync(join(s.repo, ".claude/skills/tdd/SKILL.md"), "edit\n");
    },
    capture: ["uninstall", "-v", `${REF}#v0.5.1`],
    columns: 200,
  },
  {
    name: "apm-uninstall-global-ok.txt",
    cwd: "neutral",
    setup: async (s) => {
      mkdirSync(join(s.home, ".claude/skills/other"), { recursive: true });
      writeFileSync(join(s.home, ".claude/skills/other/SKILL.md"), "x\n");
      await s.apm(["install", `${REF}#v0.5.1`, "-g", "-t", "claude,codex"]);
    },
    capture: ["uninstall", "-g", "-v", `${REF}#v0.5.1`],
    columns: 200,
  },
  {
    name: "apm-uninstall-claude-config-dir.txt",
    cwd: "neutral",
    setup: (s) =>
      s.apm(["install", SAMPLE, "-g", "-t", "claude"], claudeWork(s)),
    capture: ["uninstall", SAMPLE, "-g"],
    env: claudeWork,
    columns: 200,
  },
  {
    name: "apm-uninstall-selected-profile-only.txt",
    cwd: "neutral",
    setup: async (s) => {
      await s.apm(["install", SAMPLE, "-g", "-t", "claude"]);
      await s.apm(["install", "-g", "-t", "claude"], claudeWork(s));
    },
    capture: ["uninstall", SAMPLE, "-g"],
    env: claudeWork,
    columns: 200,
  },
  {
    name: "apm-uninstall-selected-profile-retry.txt",
    sameSandbox: true,
    capture: ["uninstall", SAMPLE, "-g"],
    columns: 200,
  },
  {
    name: "apm-uninstall-selected-profile-only-reverse.txt",
    cwd: "neutral",
    setup: async (s) => {
      await s.apm(["install", SAMPLE, "-g", "-t", "claude"], claudeWork(s));
      await s.apm(["install", "-g", "-t", "claude"]);
    },
    capture: ["uninstall", SAMPLE, "-g"],
    columns: 200,
  },
  {
    name: "apm-uninstall-selected-profile-retry-reverse.txt",
    sameSandbox: true,
    capture: ["uninstall", SAMPLE, "-g"],
    env: claudeWork,
    columns: 200,
  },
];

const MEASURED_RUN_CALLS = 29;
const QUOTA_MARGIN = 7;
const FULL_RUN_QUOTA = MEASURED_RUN_CALLS + QUOTA_MARGIN;

function baseEnv() {
  const env = { ...process.env, NO_COLOR: "1" };
  for (const key of [
    "GH_TOKEN",
    "GITHUB_TOKEN",
    "GITHUB_APM_PAT",
    "APM_GITHUB_AUTH_FIRST",
    "COLUMNS",
    "CI",
  ]) {
    delete env[key];
  }
  return env;
}

const exitOf = (command, args, options) =>
  new Promise((done, fail) => {
    const child = spawn(command, args, options);
    child.on("error", fail);
    child.on("close", (status) => done(status));
  });

export function sandbox(root) {
  const home = realpathSync(mkdtempSync(join(root, "h")));
  const repo = join(home, "repo");
  const neutral = join(home, "neutral");
  mkdirSync(repo);
  mkdirSync(neutral);
  const updateCheck = join(home, ".cache", "apm");
  mkdirSync(updateCheck, { recursive: true });
  writeFileSync(join(updateCheck, "last_version_check"), "");
  execFileSync("git", ["init", "-q"], { cwd: repo });
  const env = (columns) => ({
    ...baseEnv(),
    ...sandboxHomeEnv(home),
    GIT_TERMINAL_PROMPT: "0",
    ...(columns ? { COLUMNS: String(columns) } : {}),
  });
  const box = { home, repo, neutral, env, cwd: repo };
  box.apm = async (args, extraEnv = {}) => {
    const status = await exitOf("apm", args, {
      cwd: box.cwd,
      env: { ...env(), APM_GITHUB_AUTH_FIRST: "1", ...extraEnv },
      stdio: "ignore",
    });
    if (status !== 0) throw new Error(`setup failed: apm ${args.join(" ")}`);
  };
  return box;
}

// Both streams share one descriptor so they interleave as apm wrote them.
export async function capture(box, row, file) {
  const fd = openSync(file, "w");
  const exit = await exitOf("apm", row.capture, {
    cwd: box.cwd,
    env: { ...box.env(row.columns), ...(row.env?.(box) ?? {}) },
    stdio: [
      "ignore",
      row.streams === "err" ? "ignore" : fd,
      row.streams === "out" ? "ignore" : fd,
    ],
  });
  closeSync(fd);
  const text = normalizeHome(readFileSync(file, "utf8"), box.home);
  writeFileSync(file, text);
  return { text, exit };
}

export const caseNames = cases.map((row) => row.name);

export function sandboxChains(rows) {
  const chains = [];
  for (const row of rows) {
    if (row.sameSandbox && chains.length > 0) chains.at(-1).push(row);
    else chains.push([row]);
  }
  return chains;
}

export async function inParallel(items, limit, work) {
  const results = new Array(items.length);
  let next = 0;
  const worker = async () => {
    while (next < items.length) {
      const index = next++;
      results[index] = await work(items[index]);
    }
  };
  await Promise.all(
    Array.from({ length: Math.min(limit, items.length) }, worker),
  );
  return results;
}

const PARALLEL_SANDBOXES = 4;

async function captureChain(chain, { repoRoot, root, outDir, names, exits }) {
  const results = [];
  let box;
  for (const row of chain) {
    if (!names.includes(row.name)) continue;
    if (!box) {
      box = sandbox(root);
      box.cwd = row.cwd === "neutral" ? box.neutral : box.repo;
    }
    const fixture = join(repoRoot, "tests/fixtures", row.name);
    const committed = existsSync(fixture)
      ? readFileSync(fixture, "utf8")
      : null;
    let result;
    let exit = null;
    try {
      await row.setup?.(box);
      const captured = await capture(box, row, join(outDir, row.name));
      exit = captured.exit;
      result = verdict({
        ...captured,
        expectedExit: exits.get(row.name),
        committed,
      });
    } catch (error) {
      result = `error: ${error.message}`;
    }
    results.push([row.name, result, exit]);
  }
  return results;
}

const QUOTA_CHECKS = 3;

async function quotaForRun() {
  let quota = await checkQuota(FULL_RUN_QUOTA);
  for (let check = 1; check < QUOTA_CHECKS; check += 1) {
    const wait = waitForReset(quota, Date.now());
    if (quota.ok || wait === null) break;
    console.log(
      `anonymous GitHub quota: ${quota.remaining} left, need ${FULL_RUN_QUOTA}; waiting for the reset at ${quota.resetAt}`,
    );
    await new Promise((done) => setTimeout(done, wait));
    quota = await checkQuota(FULL_RUN_QUOTA);
  }
  console.log(
    `anonymous GitHub quota for the captures: ${quota.remaining ?? "unknown"} left, need ${FULL_RUN_QUOTA}`,
  );
  return quota;
}

export async function captureAll(repoRoot, names) {
  const quota = await quotaForRun();
  if (!quota.ok) return { status: "quota-short", quota };
  const exits = recordedExits(
    readFileSync(join(repoRoot, "tests/fixtures/README.md"), "utf8"),
  );
  const outDir = join(repoRoot, ".logs/apm-captures");
  rmSync(outDir, { recursive: true, force: true });
  mkdirSync(outDir, { recursive: true });
  const root = mkdtempSync(join(tmpdir(), "apm-cap."));
  console.log(execFileSync("apm", ["--version"], { encoding: "utf8" }).trim());

  const verdicts = new Map();
  const capturedExits = new Map();
  try {
    const chains = await inParallel(
      sandboxChains(cases),
      PARALLEL_SANDBOXES,
      (chain) => captureChain(chain, { repoRoot, root, outDir, names, exits }),
    );
    for (const [name, result, exit] of chains.flat()) {
      verdicts.set(name, result);
      capturedExits.set(name, exit);
      console.log(`${result.padEnd(14)} ${name}`);
    }
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
  return {
    status: "captured",
    quota,
    verdicts,
    exits: capturedExits,
    outDir,
  };
}

const REFRESHED = new Set(["differs", "new", "exit-mismatch"]);

export const refreshedExits = (verdicts, exits) =>
  new Map(
    [...verdicts]
      .filter(
        ([name, result]) =>
          result === "exit-mismatch" && Number.isInteger(exits.get(name)),
      )
      .map(([name]) => [name, exits.get(name)]),
  );

export function writeChanged(repoRoot, outDir, verdicts) {
  const written = [];
  for (const [name, result] of verdicts) {
    if (REFRESHED.has(result)) {
      copyFileSync(join(outDir, name), join(repoRoot, "tests/fixtures", name));
      written.push(name);
    }
  }
  return written;
}

async function main() {
  const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), "..");
  const onlyAt = process.argv.indexOf("--only");
  const run = await captureAll(
    repoRoot,
    onlyAt === -1 ? caseNames : process.argv.slice(onlyAt + 1),
  );
  const { quota, verdicts, exits, outDir } = run;
  if (run.status === "quota-short") {
    console.error(
      `anonymous GitHub quota: ${quota.remaining ?? "unknown"} left, need ${FULL_RUN_QUOTA}; resets ${quota.resetAt ?? "unknown"}. Captures taken now would hold the rate-limit line.`,
    );
    process.exit(1);
  }
  if (process.argv.includes("--write")) {
    writeChanged(repoRoot, outDir, verdicts);
    const readme = join(repoRoot, "tests/fixtures/README.md");
    writeFileSync(
      readme,
      withExits(
        markRows(readFileSync(readme, "utf8"), verdicts),
        refreshedExits(verdicts, exits),
      ),
    );
    console.log("fixtures and README marks written");
  }
  console.log(`captures in ${outDir}`);
  const failed = [...verdicts.values()].some(
    (result) => result !== "same" && result !== "differs",
  );
  process.exit(failed ? 1 : 0);
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  await main();
}
