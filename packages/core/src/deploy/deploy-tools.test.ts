import { describe, expect, it } from "vitest";
import {
  APM_DEPLOY_TARGET_FLAG,
  apmTargetFlagForTools,
  DEPLOY_TOOLS,
  deployTargetSubtrees,
  globalFolders,
  REPO_TOOL_ROOTS,
  resolveGlobalLayout,
} from "./deploy-tools";

const DEFAULT_LAYOUT = resolveGlobalLayout({
  platform: "linux",
  env: {},
  home: "/Users/ada",
  apmCwd: "/Users/ada/.maestro/.apm-scratch",
  realpath: (path) => path,
});

describe("deploy tools", () => {
  it("builds the apm -t flag from every tool's apm target", () => {
    expect(APM_DEPLOY_TARGET_FLAG).toBe(
      DEPLOY_TOOLS.map((tool) => tool.apmTarget).join(","),
    );
  });

  it("passes claude and codex as the apm -t flag value", () => {
    expect(APM_DEPLOY_TARGET_FLAG).toBe("claude,codex");
  });

  it("yields one deployed subtree per tool for a skill name", () => {
    const subtrees = deployTargetSubtrees("tdd", REPO_TOOL_ROOTS);
    expect(subtrees).toHaveLength(DEPLOY_TOOLS.length);
    expect(subtrees).toEqual(
      DEPLOY_TOOLS.map((tool) => `${tool.skillsDirPrefix}/skills/tdd`),
    );
  });

  it("scans the .claude and .agents copies a two-tool install writes", () => {
    expect(deployTargetSubtrees("tdd", REPO_TOOL_ROOTS)).toEqual([
      ".claude/skills/tdd",
      ".agents/skills/tdd",
    ]);
  });

  it("scopes the scanned subtrees to a given tool set", () => {
    expect(deployTargetSubtrees("tdd", REPO_TOOL_ROOTS, ["claude"])).toEqual([
      ".claude/skills/tdd",
    ]);
    expect(deployTargetSubtrees("tdd", REPO_TOOL_ROOTS, ["codex"])).toEqual([
      ".agents/skills/tdd",
    ]);
  });

  it("filters and orders the scoped subtrees against DEPLOY_TOOLS", () => {
    expect(
      deployTargetSubtrees("tdd", REPO_TOOL_ROOTS, ["codex", "claude"]),
    ).toEqual([".claude/skills/tdd", ".agents/skills/tdd"]);
  });

  it("defaults to every tool's subtree when no set is given", () => {
    expect(deployTargetSubtrees("tdd", REPO_TOOL_ROOTS)).toEqual(
      deployTargetSubtrees("tdd", REPO_TOOL_ROOTS, ["claude", "codex"]),
    );
  });

  it("carries a deploy-immune presence marker per tool", () => {
    expect(
      DEPLOY_TOOLS.map((tool) => [tool.apmTarget, tool.globalPresenceMarkers]),
    ).toEqual([
      ["claude", [".claude.json"]],
      ["codex", [".codex/installation_id", ".codex/config.toml"]],
    ]);
  });
});

describe("apmTargetFlagForTools", () => {
  it("emits every detected tool's token in DEPLOY_TOOLS order", () => {
    expect(apmTargetFlagForTools(["codex", "claude"])).toBe("claude,codex");
  });

  it("emits a single token for a single-tool machine (no dead .agents)", () => {
    expect(apmTargetFlagForTools(["claude"])).toBe("claude");
    expect(apmTargetFlagForTools(["codex"])).toBe("codex");
  });

  it("is empty when no supported tool is detected", () => {
    expect(apmTargetFlagForTools([])).toBe("");
  });
});

describe("globalFolders", () => {
  it("lists every Global folder by home-relative path, with the tool that writes it", () => {
    expect(globalFolders(["claude"], DEFAULT_LAYOUT)).toStrictEqual([
      { path: "~/.claude/skills", tool: "claude", detected: true },
      { path: "~/.agents/skills", tool: "codex", detected: false },
    ]);
  });

  it("marks a folder written only where its tool is detected", () => {
    expect(
      globalFolders(["codex", "claude"], DEFAULT_LAYOUT).map((f) => f.detected),
    ).toEqual([true, true]);
    expect(globalFolders([], DEFAULT_LAYOUT).map((f) => f.detected)).toEqual([
      false,
      false,
    ]);
  });
});

describe("resolveGlobalLayout", () => {
  const layoutFor = (
    value: string | undefined,
    realpath: (path: string) => string = (path) => path,
  ) =>
    resolveGlobalLayout({
      platform: "linux",
      env: value === undefined ? {} : { CLAUDE_CONFIG_DIR: value },
      home: "/Users/ada",
      apmCwd: "/Users/ada/.maestro/.apm-scratch",
      realpath,
    });

  it("keeps the full path of a Claude folder moved to the home folder itself", () => {
    expect(layoutFor("/Users/ada").roots.claude).toBe("/Users/ada");
  });

  it("keeps the default folders and markers while the variable is unset", () => {
    expect(layoutFor(undefined)).toStrictEqual({
      roots: { claude: ".claude", codex: ".agents" },
      markers: {
        claude: [".claude.json"],
        codex: [".codex/installation_id", ".codex/config.toml"],
      },
    });
  });

  it("treats a blank variable as unset, as apm does", () => {
    expect(layoutFor("  ")).toStrictEqual(layoutFor(undefined));
  });

  it("moves Claude Code's folder and marker home-relative inside HOME", () => {
    expect(layoutFor("/Users/ada/.claude-work")).toStrictEqual({
      roots: { claude: ".claude-work", codex: ".agents" },
      markers: {
        claude: [".claude-work/.claude.json"],
        codex: [".codex/installation_id", ".codex/config.toml"],
      },
    });
  });

  it("keeps an absolute folder outside HOME", () => {
    expect(layoutFor("/Volumes/work/claude/").roots.claude).toBe(
      "/Volumes/work/claude",
    );
    expect(layoutFor("/Volumes/work/claude").markers.claude).toEqual([
      "/Volumes/work/claude/.claude.json",
    ]);
  });

  it("expands a leading tilde and resolves a relative value against apm's cwd", () => {
    expect(layoutFor("~/.claude-work").roots.claude).toBe(".claude-work");
    expect(layoutFor("work/../claude").roots.claude).toBe(
      ".maestro/.apm-scratch/claude",
    );
  });

  it("resolves the symlinks of home too before comparing", () => {
    const layout = resolveGlobalLayout({
      platform: "linux",
      env: { CLAUDE_CONFIG_DIR: "/Users/ada/.claude-work" },
      home: "/link",
      apmCwd: "/Users/ada/.maestro/.apm-scratch",
      realpath: (path) => path.replace(/^\/link/, "/Users/ada"),
    });
    expect(layout.roots.claude).toBe(".claude-work");
  });

  it("compares the resolved folder with the resolved home, as apm does", () => {
    const realpath = (path: string) => path.replace(/^\/link/, "/Users/ada");
    expect(layoutFor("/link/.claude-work", realpath).roots.claude).toBe(
      ".claude-work",
    );
  });
});

describe("resolveGlobalLayout on Windows", () => {
  const claudeRoot = (value: string) =>
    resolveGlobalLayout({
      env: { CLAUDE_CONFIG_DIR: value },
      platform: "win32",
      home: "C:/Users/ada",
      apmCwd: "C:/Users/ada/.maestro/.apm-scratch",
      realpath: (path) => path,
    }).roots.claude;

  it.each([
    ["C:\\Users\\ada\\.claude-work", ".claude-work"],
    ["~\\.claude-work", ".claude-work"],
    ["D:\\work\\claude", "D:/work/claude"],
    ["C:\\Users\\ada-too\\.claude", "C:/Users/ada-too/.claude"],
  ])("reads %s as %s", (value, root) => {
    expect(claudeRoot(value)).toBe(root);
  });

  it("names a folder outside the home folder in full", () => {
    const layout = resolveGlobalLayout({
      env: { CLAUDE_CONFIG_DIR: "D:\\claude" },
      platform: "win32",
      home: "C:/Users/ada",
      apmCwd: "C:/Users/ada/.maestro/.apm-scratch",
      realpath: (path) => path,
    });

    expect(globalFolders(["claude"], layout)[0]?.path).toBe("D:/claude/skills");
  });
});

describe("Global folder names under a moved folder", () => {
  const moved = {
    roots: { claude: "/Volumes/work/claude", codex: ".agents" },
    markers: {
      claude: ["/Volumes/work/claude/.claude.json"],
      codex: [".codex/installation_id", ".codex/config.toml"],
    },
  };

  it("names an absolute folder in full and a home folder from ~/", () => {
    expect(globalFolders(["claude"], moved).map((f) => f.path)).toEqual([
      "/Volumes/work/claude/skills",
      "~/.agents/skills",
    ]);
  });

  it("scopes a skill's subtrees to the moved folder", () => {
    expect(deployTargetSubtrees("tdd", moved.roots, ["claude"])).toEqual([
      "/Volumes/work/claude/skills/tdd",
    ]);
  });
});
