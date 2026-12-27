import { describe, expect, it } from "vitest";
import {
  checkPrerequisites,
  checkSummary,
  formatGaps,
} from "../../scripts/bootstrap.mjs";

interface FakeTool {
  name: string;
  /** Version banner `--version` prints; absent means the command is not found. */
  banner?: string;
}

/** A fake command runner answering only `<tool> --version`. */
function stubRun(tools: FakeTool[]) {
  return (cmd: string, args: string[]) => {
    if (args[0] !== "--version") throw new Error(`unexpected args for ${cmd}`);
    const tool = tools.find((entry) => entry.name === cmd);
    if (tool === undefined || tool.banner === undefined) {
      throw Object.assign(new Error(`${cmd}: command not found`), {
        code: "ENOENT",
      });
    }
    return `${tool.banner}\n`;
  };
}

const apmRange = { floor: "0.38.1", ceiling: "0.40.2" };

function apmWarningFor(
  apmVersion: string,
  { platform = "darwin", range = apmRange } = {},
) {
  return checkPrerequisites({
    nodeVersion: "v24.1.0",
    requiredMajor: 24,
    platform,
    apmRange: range,
    run: stubRun([
      { name: "pnpm", banner: "11.24.0" },
      {
        name: "apm",
        banner: `Agent Package Manager (APM) CLI version ${apmVersion}`,
      },
    ]),
  }).apmWarning;
}

describe("checkPrerequisites", () => {
  it("reports no gaps and no warning when everything matches", () => {
    const result = checkPrerequisites({
      nodeVersion: "v24.1.0",
      requiredMajor: 24,
      platform: "darwin",
      apmRange,
      run: stubRun([
        { name: "pnpm", banner: "11.24.0" },
        {
          name: "apm",
          banner: "Agent Package Manager (APM) CLI version 0.39.1",
        },
      ]),
    });

    expect(result.gaps).toEqual([]);
    expect(result.apmWarning).toBeNull();
  });

  it("collects every gap in one pass, with the exact remedy for each", () => {
    const result = checkPrerequisites({
      nodeVersion: "v22.1.0",
      requiredMajor: 24,
      platform: "darwin",
      apmRange,
      run: stubRun([]),
    });

    expect(result.gaps).toHaveLength(3);
    expect(result.gaps.map((gap) => gap.tool)).toEqual(["Node", "pnpm", "apm"]);
    const [nodeGap, pnpmGap, apmGap] = result.gaps;
    expect(nodeGap?.fix).toContain("https://nodejs.org/");
    expect(nodeGap?.fix).toContain("v22.1.0");
    expect(pnpmGap?.fix).toBe("Run `npm install --global pnpm`");
    expect(apmGap?.fix).toBe("Run `curl -sSL https://aka.ms/apm-unix | sh`");
  });

  const pnpmGapsFor = (banner: string) =>
    checkPrerequisites({
      nodeVersion: "v24.1.0",
      requiredMajor: 24,
      platform: "darwin",
      apmRange,
      run: stubRun([
        { name: "pnpm", banner },
        {
          name: "apm",
          banner: "Agent Package Manager (APM) CLI version 0.39.1",
        },
      ]),
    }).gaps;

  it.each(["8.15.9", "9.15.9"])(
    "refuses pnpm %s, which ignores packageManager, and names the version found",
    (version) => {
      expect(pnpmGapsFor(version)).toEqual([
        {
          tool: "pnpm",
          fix: `Run \`npm install --global pnpm\` (found ${version})`,
        },
      ]);
    },
  );

  it.each(["10.0.0", "11.29.0", "12.31.0"])("accepts pnpm %s", (version) => {
    expect(pnpmGapsFor(version)).toEqual([]);
  });

  it.each([
    ["at the floor", "0.38.1"],
    ["inside the range", "0.39.4"],
    ["at the ceiling", "0.40.2"],
  ])("prints no apm warning %s", (_place, apmVersion) => {
    expect(apmWarningFor(apmVersion)).toBeNull();
  });

  it("warns that an apm below the floor is too old, naming the range and the pinned install", () => {
    expect(apmWarningFor("0.38.0")).toBe(
      "apm 0.38.0 is older than Maestro supports. Maestro supports apm 0.38.1 to 0.40.2 and is tested with 0.40.2. Run `curl -sSL https://aka.ms/apm-unix | sh -s -- @v0.40.2` to install apm 0.40.2. Continuing anyway.",
    );
  });

  it("warns that an apm above the ceiling is untested, naming the range and the pinned install", () => {
    expect(apmWarningFor("0.40.3")).toBe(
      "apm 0.40.3 is newer than Maestro supports and isn't tested with Maestro. Maestro supports apm 0.38.1 to 0.40.2 and is tested with 0.40.2. Run `curl -sSL https://aka.ms/apm-unix | sh -s -- @v0.40.2` to install apm 0.40.2. Continuing anyway.",
    );
  });

  it("names the single supported apm when the floor is the ceiling", () => {
    const range = { floor: "0.39.1", ceiling: "0.39.1" };

    expect(apmWarningFor("0.38.1", { range })).toBe(
      "apm 0.38.1 is older than Maestro supports. Maestro supports apm 0.39.1. Run `curl -sSL https://aka.ms/apm-unix | sh -s -- @v0.39.1` to install apm 0.39.1. Continuing anyway.",
    );
    expect(apmWarningFor("0.40.0", { range })).toBe(
      "apm 0.40.0 is newer than Maestro supports and isn't tested with Maestro. Maestro supports apm 0.39.1. Run `curl -sSL https://aka.ms/apm-unix | sh -s -- @v0.39.1` to install apm 0.39.1. Continuing anyway.",
    );
  });

  it("names the pinned Windows install in the apm warning on win32", () => {
    expect(apmWarningFor("0.40.3", { platform: "win32" })).toBe(
      "apm 0.40.3 is newer than Maestro supports and isn't tested with Maestro. Maestro supports apm 0.38.1 to 0.40.2 and is tested with 0.40.2. Run `$env:VERSION = 'v0.40.2'; irm https://aka.ms/apm-windows | iex` to install apm 0.40.2. Continuing anyway.",
    );
  });

  it("prints the Windows apm install line when the gap is on win32", () => {
    const result = checkPrerequisites({
      nodeVersion: "v24.1.0",
      requiredMajor: 24,
      platform: "win32",
      apmRange,
      run: stubRun([{ name: "pnpm", banner: "11.24.0" }]),
    });

    expect(result.gaps).toHaveLength(1);
    expect(result.gaps[0]?.fix).toBe(
      "Run `irm https://aka.ms/apm-windows | iex`",
    );
  });
});

describe("checkSummary", () => {
  it("calls the tools ready when apm printed no warning", () => {
    expect(checkSummary(null)).toBe(
      "[bootstrap] Node, pnpm and apm are ready.",
    );
  });

  it("calls the tools installed when apm printed a warning", () => {
    expect(checkSummary(apmWarningFor("0.40.3"))).toBe(
      "[bootstrap] Node, pnpm and apm are installed.",
    );
  });
});

describe("formatGaps", () => {
  it("lists one line per gap under a single refusal heading", () => {
    const text = formatGaps([
      {
        tool: "Node",
        fix: "Install Node 24 or newer from https://nodejs.org/ (found v22.1.0)",
      },
      { tool: "pnpm", fix: "Run `npm install --global pnpm`" },
    ]);

    expect(text).toBe(
      [
        "[bootstrap] cannot start — fix these first:",
        "  - Node: Install Node 24 or newer from https://nodejs.org/ (found v22.1.0)",
        "  - pnpm: Run `npm install --global pnpm`",
      ].join("\n"),
    );
  });
});
