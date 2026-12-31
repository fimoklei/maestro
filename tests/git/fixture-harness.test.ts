import { execFileSync } from "node:child_process";
import { mkdir, mkdtemp, readFile, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { readPromptFile } from "../../packages/core/src/harness/prompt-file";
import {
  addToLatestRelease,
  buildFixtureHarness,
  cloneFixtureHarness,
  FIXTURE_ORIGIN,
  FIXTURE_RELEASES,
  publishFixtureRelease,
  pushUnreleasedChange,
} from "../../scripts/fixture-harness.mjs";
import { removeGitTempTree } from "../helpers/git-fixture";

const fixtureDir = fileURLToPath(
  new URL("../fixtures/fixture-harness", import.meta.url),
);

const COMMITS = {
  "v1.0.0": "7cbccb26064d250a8f124fb91a203187a2f9cd02",
  "v1.1.0": "6a721883b5199c2878cef1b422e0965ea5e9f381",
  "v2.0.0": "868741f17cfa88f024861a5df004862cb531a594",
};

const tags = (bare: string) =>
  execFileSync(
    "git",
    ["-C", bare, "for-each-ref", "--format=%(refname) %(objectname)"],
    { encoding: "utf8" },
  );

describe("the scenarios' fixture Harness", () => {
  let root: string;

  beforeEach(async () => {
    root = await mkdtemp(join(tmpdir(), "maestro-fixture-harness-"));
  });

  afterEach(async () => {
    await removeGitTempTree(root);
  });

  it("builds the same commit for each release on every run", () => {
    const first = buildFixtureHarness({ fixtureDir, workDir: join(root, "a") });
    const second = buildFixtureHarness({
      fixtureDir,
      workDir: join(root, "b"),
    });

    expect(Object.keys(first)).toEqual(FIXTURE_RELEASES);
    expect(second).toEqual(first);
  });

  it("builds the commits every system gives", () => {
    expect(
      buildFixtureHarness({ fixtureDir, workDir: join(root, "work") }),
    ).toEqual(COMMITS);
  });

  it("builds the same commits under a developer's own git settings", async () => {
    const home = join(root, "home");
    const settings = join(home, ".config", "git");
    await mkdir(settings, { recursive: true });
    await writeFile(
      join(home, ".gitconfig"),
      "[commit]\n\tgpgSign = true\n[core]\n\tautocrlf = true\n\thooksPath = missing\n[i18n]\n\tcommitEncoding = latin1\n",
    );
    await writeFile(join(settings, "ignore"), "prompts/\n");
    await writeFile(
      join(settings, "attributes"),
      "*.md working-tree-encoding=UTF-16\n",
    );
    vi.stubEnv("GIT_CONFIG_COUNT", undefined);
    vi.stubEnv("GIT_CONFIG_GLOBAL", undefined);
    vi.stubEnv("XDG_CONFIG_HOME", undefined);
    vi.stubEnv("HOME", home);

    expect(
      buildFixtureHarness({ fixtureDir, workDir: join(root, "work") }),
    ).toEqual(COMMITS);
  });

  it("clones with the GitHub address as origin", () => {
    const workDir = join(root, "work");
    const bareDir = join(root, "fixture.git");
    const cloneDir = join(root, "clone");
    buildFixtureHarness({ fixtureDir, workDir });
    publishFixtureRelease({ workDir, bareDir, release: "v1.0.0" });

    cloneFixtureHarness({ bareDir, cloneDir });

    expect(
      execFileSync("git", ["-C", cloneDir, "config", "remote.origin.url"], {
        encoding: "utf8",
      }).trim(),
    ).toBe(FIXTURE_ORIGIN);
  });

  it("publishes only the releases up to the one asked for", () => {
    const workDir = join(root, "work");
    const bare = join(root, "fixture.git");
    const commits = buildFixtureHarness({ fixtureDir, workDir });

    publishFixtureRelease({ workDir, bareDir: bare, release: "v2.0.0" });
    publishFixtureRelease({ workDir, bareDir: bare, release: "v1.1.0" });

    expect(tags(bare)).toBe(
      [
        `refs/heads/main ${commits["v1.1.0"]}`,
        `refs/tags/v1.0.0 ${commits["v1.0.0"]}`,
        `refs/tags/v1.1.0 ${commits["v1.1.0"]}`,
        "",
      ].join("\n"),
    );
  });

  it("pushes one untagged change to a skill after the published release", () => {
    const workDir = join(root, "work");
    const bare = join(root, "fixture.git");
    const commits = buildFixtureHarness({ fixtureDir, workDir });
    publishFixtureRelease({ workDir, bareDir: bare, release: "v2.0.0" });

    pushUnreleasedChange({ workDir, bareDir: bare, skill: "commit-message" });

    const git = (...args: string[]) =>
      execFileSync("git", ["-C", bare, ...args], { encoding: "utf8" }).trim();
    expect(git("rev-parse", "main~1")).toBe(commits["v2.0.0"]);
    expect(git("tag", "--points-at", "main")).toBe("");
    expect(git("diff", "--name-only", "v2.0.0", "main")).toBe(
      ".apm/skills/commit-message/SKILL.md",
    );
  });

  it("adds a file to the latest release, moving its tag and leaving the earlier releases", () => {
    const workDir = join(root, "work");
    const commits = buildFixtureHarness({ fixtureDir, workDir });

    const latest = addToLatestRelease({
      workDir,
      files: { ".maestro/categories.yml": "version: 1\n" },
    });

    const git = (...args: string[]) =>
      execFileSync("git", ["-C", workDir, ...args], {
        encoding: "utf8",
      }).trim();
    expect(git("rev-parse", "v2.0.0^{commit}")).toBe(latest);
    expect(latest).not.toBe(commits["v2.0.0"]);
    expect(git("rev-parse", "v1.1.0^{commit}")).toBe(commits["v1.1.0"]);
    expect(git("show", "v2.0.0:.maestro/categories.yml")).toBe("version: 1");
    expect(git("diff", "--name-only", `${commits["v2.0.0"]}`, "v2.0.0")).toBe(
      ".maestro/categories.yml",
    );
  });

  it("starts no maintenance or gc outside the test run's git settings", async () => {
    const workDir = join(root, "work");
    const bare = join(root, "fixture.git");
    const trace = join(root, "trace.log");
    vi.stubEnv("GIT_CONFIG_COUNT", undefined);
    vi.stubEnv("GIT_CONFIG_GLOBAL", undefined);
    vi.stubEnv("HOME", join(root, "home-without-config"));
    vi.stubEnv("GIT_TRACE", trace);

    buildFixtureHarness({ fixtureDir, workDir });
    publishFixtureRelease({ workDir, bareDir: bare, release: "v2.0.0" });
    publishFixtureRelease({ workDir, bareDir: bare, release: "v1.1.0" });
    pushUnreleasedChange({ workDir, bareDir: bare, skill: "commit-message" });

    const log = await readFile(trace, "utf8");
    expect(log).toMatch(/receive-pack/);
    expect(log).not.toMatch(/run_command: .*\bgit (maintenance|gc)\b/);
  });

  it("holds the same three prompts in every release, one with an Example", () => {
    const workDir = join(root, "work");
    buildFixtureHarness({ fixtureDir, workDir });
    const show = (release: string, file: string) =>
      execFileSync("git", ["-C", workDir, "show", `${release}:${file}`], {
        encoding: "utf8",
      });

    for (const release of FIXTURE_RELEASES) {
      const prompts = execFileSync(
        "git",
        ["-C", workDir, "ls-tree", "--name-only", release, ".maestro/prompts/"],
        { encoding: "utf8" },
      )
        .trim()
        .split("\n")
        .map((path) => {
          const raw = show(release, path);
          return {
            path,
            hasExample: readPromptFile(raw).example !== "",
          };
        });

      expect(prompts).toEqual([
        {
          path: ".maestro/prompts/bug-report.md",
          hasExample: true,
        },
        {
          path: ".maestro/prompts/explain-code.md",
          hasExample: false,
        },
        {
          path: ".maestro/prompts/plan-feature.md",
          hasExample: false,
        },
      ]);
    }
  });
});
