import { describe, expect, it } from "vitest";
import { recordFormerCopies } from "../../scripts/smoke-copies.mjs";
import {
  parseScenarioArg,
  readGlobalCockpit,
  SCENARIO_NAMES,
  scenarioMismatch,
} from "../../scripts/smoke-scenarios.mjs";

const ONE_STATE_AT_A_TIME = [
  "global-one-tool",
  "global-differing-copies",
  "global-former-folder",
];

const skill = (name: string) => ({
  type: "skill" as const,
  name,
  version: "v2.0.0",
});

describe("parseScenarioArg on Global's states", () => {
  it.each(ONE_STATE_AT_A_TIME)(
    "takes %s beside a repository scenario",
    (name) => {
      expect(parseScenarioArg(["--scenario", `behind,${name}`])).toEqual([
        "behind",
        name,
      ]);
    },
  );

  it.each(["global-folders", "global-one-tool", "no-tools"])(
    "refuses %s beside global-differing-copies",
    (other) => {
      expect(() =>
        parseScenarioArg(["--scenario", `${other},global-differing-copies`]),
      ).toThrow(
        `${other}, global-differing-copies each set up Global: seed them in separate runs`,
      );
    },
  );

  it("keeps global-folders as Global's state in all", () => {
    const all = parseScenarioArg(["--scenario", "all"]);
    expect(all).toContain("global-folders");
    expect(all).toEqual(
      SCENARIO_NAMES.filter((name) => !ONE_STATE_AT_A_TIME.includes(name)),
    );
  });
});

describe("Global folders that Global does not write", () => {
  const reading = readGlobalCockpit({
    deployState: {
      primitives: [skill("code-review")],
      folders: [
        {
          path: "~/.claude/skills",
          tool: "claude",
          detected: true,
          primitives: [skill("code-review")],
        },
        {
          path: "~/.agents/skills",
          tool: "codex",
          detected: false,
          primitives: [],
          strayCopies: [
            { name: "code-review", atRelease: false },
            { name: "test-plan", atRelease: true },
          ],
        },
        {
          path: "~/.claude-work/skills",
          tool: "claude",
          detected: false,
          former: true,
          primitives: [skill("code-review")],
        },
      ],
      skipped: [],
      otherOrigins: [],
      releaseHead: { release: "v2.0.0", latestRelease: "v2.0.0" },
    },
    drift: { behind: [] },
  });

  it("reads the copies each still contains", () => {
    expect(reading.unwritten).toEqual({
      "~/.agents/skills": { former: false, copies: 2, differing: 1 },
      "~/.claude-work/skills": { former: true, copies: 1, differing: 0 },
    });
  });

  it("names one that differs from what the scenario declares", () => {
    const mismatch = (copies: number) =>
      scenarioMismatch(
        {
          name: "global-former-folder",
          expect: {
            unwritten: {
              "~/.claude-work/skills": { former: true, copies, differing: 0 },
            },
          },
        },
        "Global",
        reading,
      );
    expect(mismatch(1)).toBeNull();
    expect(mismatch(3)).toBe(
      'scenario "global-former-folder" (Global): unwritten Global folder ~/.claude-work/skills expected "former, 3 copies, 0 differing", got "former, 1 copies, 0 differing"',
    );
  });
});

describe("recordFormerCopies", () => {
  const lockfile = [
    "  deployed_files:",
    "  - .agents/skills/code-review",
    "  - .claude/skills/code-review",
    "  - .claude/skills/code-review/SKILL.md",
    "  deployed_file_hashes:",
    "    .claude/skills/code-review/SKILL.md: sha256:aa",
    "deployments:",
    "- kind: project-relative",
    "  target: claude",
    "  value: .claude/skills/code-review/SKILL.md",
    "  content_hash: sha256:aa",
    "- kind: project-relative",
    "  target: codex",
    "  value: .agents/skills/code-review/SKILL.md",
    "  content_hash: sha256:aa",
    "",
  ].join("\n");

  it("records each Claude Code copy a second time under the former folder", () => {
    expect(recordFormerCopies(lockfile, ".claude-work")).toBe(
      [
        "  deployed_files:",
        "  - .agents/skills/code-review",
        "  - .claude/skills/code-review",
        "  - .claude-work/skills/code-review",
        "  - .claude/skills/code-review/SKILL.md",
        "  - .claude-work/skills/code-review/SKILL.md",
        "  deployed_file_hashes:",
        "    .claude/skills/code-review/SKILL.md: sha256:aa",
        "    .claude-work/skills/code-review/SKILL.md: sha256:aa",
        "deployments:",
        "- kind: project-relative",
        "  target: claude",
        "  value: .claude/skills/code-review/SKILL.md",
        "  content_hash: sha256:aa",
        "- kind: project-relative",
        "  target: claude",
        "  value: .claude-work/skills/code-review/SKILL.md",
        "  content_hash: sha256:aa",
        "- kind: project-relative",
        "  target: codex",
        "  value: .agents/skills/code-review/SKILL.md",
        "  content_hash: sha256:aa",
        "",
      ].join("\n"),
    );
  });
});
