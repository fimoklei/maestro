import { describe, expect, it } from "vitest";
import { formerClaudeProfiles } from "./former-claude-folders";
import { DEFAULT_GLOBAL_LAYOUT } from "./global-layout.fake";

const HOME = "/home/me";
const MOVED = {
  ...DEFAULT_GLOBAL_LAYOUT,
  roots: { ...DEFAULT_GLOBAL_LAYOUT.roots, claude: ".claude-work" },
};
const row = (value: string) => ({ target: "claude", value });

describe("formerClaudeProfiles", () => {
  it("gives a former folder that resolves outside HOME no profile", () => {
    expect(
      formerClaudeProfiles({
        deployments: [
          row(".claude/skills/tdd/SKILL.md"),
          row(".claude-old/skills/tdd/SKILL.md"),
        ],
        layout: MOVED,
        home: HOME,
        realpath: (path) =>
          path === `${HOME}/.claude-old` ? "/elsewhere/claude" : path,
      }),
    ).toEqual([{ configDir: null }]);
  });

  it("gives a former folder that resolves to HOME itself no profile", () => {
    expect(
      formerClaudeProfiles({
        deployments: [row(".claude-old/skills/tdd/SKILL.md")],
        layout: MOVED,
        home: HOME,
        realpath: () => HOME,
      }),
    ).toEqual([]);
  });

  it("names the variable's folder by its path under HOME", () => {
    expect(
      formerClaudeProfiles({
        deployments: [row(".claude-work/skills/tdd/SKILL.md")],
        layout: DEFAULT_GLOBAL_LAYOUT,
        home: HOME,
        realpath: (path) => path,
      }),
    ).toEqual([{ configDir: `${HOME}/.claude-work` }]);
  });

  it("keeps a former folder below a Windows home", () => {
    const profiles = formerClaudeProfiles({
      deployments: [row(".claude-work/skills/tdd/SKILL.md")],
      layout: DEFAULT_GLOBAL_LAYOUT,
      home: "C:/Users/me",
      realpath: (path) => path.replaceAll("\\", "/"),
    });

    expect(profiles).toHaveLength(1);
  });
});
