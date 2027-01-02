import { execFileSync, spawn } from "node:child_process";
import {
  appendFileSync,
  closeSync,
  mkdirSync,
  mkdtempSync,
  openSync,
  readdirSync,
  readFileSync,
  realpathSync,
  renameSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { sandboxHomeEnv } from "./lib/sandbox-home-env.mjs";

export function normalizeHome(text, home) {
  return text
    .replaceAll(home, "/Users/dev")
    .replaceAll(home.replaceAll("/", "-"), "-Users-dev");
}

const HARNESS = "fimoklei/maestro-test-harness";
const MISSING = "fimoklei/maestro-test-harness-missing";
const REF = `github.com/${HARNESS}/skills/tdd`;
const REF6 = `github.com/${HARNESS}/.apm/skills/tdd`;
const REF47 = `github.com/${HARNESS}/.apm/skills/47`;
const ROOT = `github.com/${HARNESS}#v0.6.0`;
const SAMPLE = "microsoft/apm-sample-package#v1.0.0";
const claudeWork = (s) => ({ CLAUDE_CONFIG_DIR: join(s.home, ".claude-work") });

const BOTH_SKILLS = ["install", ROOT, "--skill", "47", "--skill", "tdd"];

const recreateRoot = (s, root) => {
  appendFileSync(join(root, ".claude/skills/tdd/SKILL.md"), "edit\n");
  const folder = join(s.home, ".apm/deployment-receipts");
  for (const name of readdirSync(folder)) {
    const receipt = join(folder, name);
    const text = readFileSync(receipt, "utf8");
    const moved = text.replace(
      /("root_identity":\s*\[\s*\d+,\s*)(\d+)/,
      (_match, head, inode) => `${head}${BigInt(inode) + 1n}`,
    );
    if (moved === text) throw new Error(`no root_identity in ${name}`);
    writeFileSync(receipt, moved);
  }
};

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
    name: "apm-install-receipt-refused-global.txt",
    cwd: "neutral",
    setup: async (s) => {
      await s.apm([...BOTH_SKILLS, "-g", "-t", "claude,codex"]);
      recreateRoot(s, s.home);
    },
    capture: [...BOTH_SKILLS, "-g", "-t", "claude,codex"],
    columns: 200,
  },
  {
    name: "apm-install-receipt-refused-repo.txt",
    setup: async (s) => {
      await s.apm([...BOTH_SKILLS, "-t", "claude,codex"]);
      recreateRoot(s, s.repo);
    },
    capture: [...BOTH_SKILLS, "-t", "claude,codex"],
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

async function recordChain(chain, { root, outDir, names }) {
  const captures = [];
  let box;
  for (const row of chain) {
    if (!names.includes(row.name)) continue;
    if (!box) {
      box = sandbox(root);
      box.cwd = row.cwd === "neutral" ? box.neutral : box.repo;
    }
    try {
      await row.setup?.(box);
      const captured = await capture(box, row, join(outDir, row.name));
      captures.push({ name: row.name, ...captured });
    } catch (error) {
      captures.push({ name: row.name, error: error.message });
    }
  }
  return captures;
}

export async function recordCases(names) {
  const root = mkdtempSync(join(tmpdir(), "apm-cap."));
  const outDir = join(root, "captures");
  mkdirSync(outDir);
  try {
    const chains = await inParallel(
      sandboxChains(cases),
      PARALLEL_SANDBOXES,
      (chain) => recordChain(chain, { root, outDir, names }),
    );
    return chains.flat();
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
}

export const apmVersion = () =>
  execFileSync("apm", ["--version"], { encoding: "utf8" }).trim();
