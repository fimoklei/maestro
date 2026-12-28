import { readdirSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { touchesApm } from "../../scripts/apm-lane.mjs";
import { pathsOf } from "../../scripts/lib/rule-paths.mjs";

const workflow = readFileSync(".github/workflows/ci.yml", "utf8");
const retryWorkflow = readFileSync(".github/workflows/apm-retry.yml", "utf8");
const browserCheckWorkflow = readFileSync(
  ".github/workflows/browser-check.yml",
  "utf8",
);
const jobs = new Map<string, string>(
  [
    ...workflow.matchAll(/\n {2}([a-z-]+):\n([\s\S]*?)(?=\n {2}[a-z-]+:\n|$)/g),
  ].map(([, name = "", body = ""]) => [name, body]),
);
const apmJob = jobs.get("apm");
const scopeJob = jobs.get("apm-scope") ?? "";
const heldBumpJob = jobs.get("apm-held-bump") ?? "";
const fixturesJob = jobs.get("apm-fixtures") ?? "";
const botCommitsJob = jobs.get("apm-bot-commits") ?? "";
const token =
  /secrets\.|github\.token|GITHUB_TOKEN|GH_TOKEN|GITHUB_APM_PAT|: write/;

describe("the apm lane's paths", () => {
  const patterns =
    pathsOf(readFileSync(".claude/rules/apm-driver.md", "utf8")) ?? [];

  it.each([
    "apm-range.json",
    "packages/core/src/deploy/apm-cli-driver.ts",
    "packages/core/src/lockfile/parse.ts",
    "tests/fixtures/apm-install-ok.txt",
    "tests/integration/apm-canary.test.ts",
    "docs/apm-behavior.md",
    "scripts/apm-gate.mjs",
    "scripts/capture-apm-fixtures.mjs",
    "scripts/apm-refresh.mjs",
    "scripts/run-apm-canary.sh",
  ])("run the apm lane for %s", (path) => {
    expect(touchesApm(["README.md", path], patterns)).toBe(true);
  });

  it("skip the apm lane for web-only changes", () => {
    expect(
      touchesApm(
        [
          "packages/web/src/app.tsx",
          "packages/web/src/app.test.tsx",
          "docs/apm-upgrade-notes.md",
        ],
        patterns,
      ),
    ).toBe(false);
  });
});

describe("the CI workflow", () => {
  it("runs the git lane that the affected-test runs leave out", () => {
    const { scripts } = JSON.parse(readFileSync("package.json", "utf8"));
    const gitLane = /--project git\b/;

    expect(scripts["test:affected"]).not.toMatch(gitLane);
    expect(scripts["test:related"]).not.toMatch(gitLane);
    expect(jobs.get("test")).toMatch(gitLane);
    expect(jobs.get("verify")).toMatch(/needs:[^\n]*\btest\b/);
  });

  it("runs apm in a job that names no secret and no token", () => {
    expect(apmJob).not.toMatch(token);
  });

  it("runs apm in no job that holds a token", () => {
    for (const body of jobs.values()) {
      if (token.test(body))
        expect(body).not.toMatch(
          /apm:gate|aka\.ms\/apm|run-apm-canary|setup\n/,
        );
    }
  });

  it("keeps the workflow's default token read-only", () => {
    expect(workflow).toMatch(/\npermissions:\n {2}contents: read\n\n/);
  });

  it("scopes the apm lane on the whole branch since its merge base with main, failing on a scope error", () => {
    expect(scopeJob).toContain("fetch-depth: 0");
    expect(scopeJob).toContain("+refs/heads/main:refs/remotes/origin/main");
    expect(scopeJob).toMatch(
      /shell: bash\n\s+run: node scripts\/apm-lane\.mjs/,
    );
  });

  it("reports a held bump for the pull request the scope resolved, on a dispatched run too", () => {
    expect(heldBumpJob).toContain("needs.apm-scope.outputs.pr != ''");
    expect(heldBumpJob).toContain(
      "PR_NUMBER: $" + "{{ needs.apm-scope.outputs.pr }}",
    );
    expect(heldBumpJob).not.toContain("github.event.pull_request.number");
    expect(heldBumpJob).not.toContain("github.event.pull_request.head.repo");
  });

  it("commits the refreshed fixtures only to a Renovate bump, and only when they changed", () => {
    expect(fixturesJob).toContain(
      "github.event.pull_request.user.login == 'renovate[bot]'",
    );
    expect(fixturesJob).toContain("node base/scripts/apm-refresh.mjs");
    expect(fixturesJob).toContain(
      "if: steps.commit.outputs.committed == 'true'",
    );
  });

  it("makes the fixture commit through the API, so GitHub signs it, and holds no git credential", () => {
    expect(fixturesJob).toContain(
      "node base/scripts/apm-fixture-commit.mjs head",
    );
    expect(fixturesJob).not.toMatch(/git (commit|push)/);
    expect(fixturesJob).toMatch(/path: head\n\s+persist-credentials: false/);
    expect(fixturesJob).toMatch(
      /permissions:\n\s+contents: write\n\s+actions: write\n\s+steps:/,
    );
  });

  it("checks every bot commit on a Renovate apm bump with main's script and a read-only token", () => {
    expect(botCommitsJob).toContain(
      "if: needs.apm-scope.outputs.run == 'true' && needs.apm-scope.outputs.author == 'renovate[bot]'",
    );
    expect(botCommitsJob).toMatch(
      /permissions:\n\s+contents: read\n\s+pull-requests: read\n\s+steps:/,
    );
    expect(botCommitsJob).toMatch(/ref: main\n\s+persist-credentials: false/);
    expect(botCommitsJob).toContain(
      'node scripts/apm-bot-commits.mjs "$GITHUB_REPOSITORY" "$PR_NUMBER"',
    );
    expect(scopeJob).toContain(
      "author: $" + "{{ steps.scope.outputs.author }}",
    );
  });

  it("runs only main's scripts where it can write, and treats the bump's branch as data", () => {
    expect(fixturesJob).toMatch(
      /ref: main\n\s+path: base\n\s+persist-credentials: false/,
    );
    expect(fixturesJob).toContain("path: head");
    const commands = [
      ...fixturesJob.matchAll(/\b(node|pnpm|npx|bash|sh)\s+\S+/g),
    ].map(([command]) => command);
    expect(commands.length).toBeGreaterThan(0);
    for (const command of commands)
      expect(command).toMatch(/^(node base\/scripts\/|pnpm install$)/);
    expect(fixturesJob).toMatch(
      /uses: pnpm\/setup@[\s\S]*working-directory: base\n[\s\S]*working-directory: base\n\s+run: pnpm install /,
    );
  });

  it("installs the scripts' dependencies without their install scripts where a job runs a script without the setup", () => {
    const scriptJobs = [...jobs.values(), retryWorkflow].filter(
      (body) =>
        /node (base\/)?scripts\//.test(body) &&
        !body.includes("uses: ./.github/actions/setup\n"),
    );
    expect(scriptJobs.length).toBeGreaterThan(0);
    for (const body of scriptJobs)
      expect(body).toMatch(/pnpm install --frozen-lockfile --ignore-scripts/);
  });

  it("starts CI on the head that the fixture commit made", () => {
    expect(workflow).toMatch(
      /\non:\n {2}pull_request:\n {2}workflow_dispatch:\n/,
    );
    expect(fixturesJob).toContain('--ref "$HEAD_REF"');
  });

  it("reports verify only after the fixtures are committed", () => {
    expect(jobs.get("verify")).toContain(
      "needs: [checks, lint-windows, test, test-windows, apm-scope, apm, apm-fixtures, apm-bot-commits]",
    );
    expect(jobs.get("verify")).toContain(
      '[ "$BOT_COMMITS_RESULT" = success ] || [ "$BOT_COMMITS_RESULT" = skipped ]',
    );
  });

  it("fails verify unless a default Windows clone has LF files and passes lint", () => {
    const windowsJob = jobs.get("lint-windows") ?? "";
    expect(windowsJob).toContain("runs-on: windows-latest");
    expect(windowsJob).toMatch(
      /git config --global core\.autocrlf true\n[\s\S]*actions\/checkout@[\s\S]*run: pnpm line-endings\n[\s\S]*run: pnpm lint\n/,
    );
    expect(windowsJob).not.toMatch(/\bif:|continue-on-error/);
    expect(jobs.get("verify")).toMatch(
      /\n\s+RESULTS: .*needs\.lint-windows\.result/,
    );
  });

  it("runs every Linux test job with a temporary folder reached through a link", () => {
    const linuxTestJobs = [...jobs].filter(
      ([, body]) =>
        body.includes("runs-on: ubuntu-latest") && body.includes("pnpm test"),
    );

    expect(linuxTestJobs.map(([name]) => name)).toContain("test");
    for (const [, body] of linuxTestJobs) {
      const steps = body.split(/\n {6}- /);
      const linkStep = steps.findIndex(
        (step) =>
          step.includes('ln -s "$RUNNER_TEMP/real" "$RUNNER_TEMP/link"') &&
          step.includes('echo "TMPDIR=$RUNNER_TEMP/link" >> "$GITHUB_ENV"'),
      );
      const testStep = steps.findIndex((step) => step.includes("pnpm test"));

      expect(steps[linkStep]).toBeDefined();
      expect(steps[linkStep]).not.toMatch(/\bif:|continue-on-error/);
      expect(linkStep).toBeLessThan(testStep);
      expect(body).not.toMatch(/\bTMPDIR:/);
    }
  });

  describe("its Windows tests", () => {
    const windowsTests = jobs.get("test-windows") ?? "";
    const webRun = windowsTests.match(/run: >-((?:\n {10}.*)+)/)?.[1] ?? "";

    it("fail verify when they fail", () => {
      expect(windowsTests).toContain("runs-on: windows-latest");
      expect(windowsTests).not.toMatch(/\bif:|continue-on-error/);
      expect(jobs.get("verify")).toMatch(/needs:[^\n]*\btest-windows\b/);
      expect(jobs.get("verify")).toMatch(
        /\n\s+RESULTS: .*needs\.test-windows\.result/,
      );
    });

    it("run the whole core and integration lanes", () => {
      expect(windowsTests).toMatch(
        /\n\s+run: pnpm test --project core --project integration\n/,
      );
    });

    it("run every web test that reads files from disk", () => {
      const scans = readdirSync("packages/web/src", {
        recursive: true,
        encoding: "utf8",
      })
        .map((name) => `packages/web/src/${name.replaceAll("\\", "/")}`)
        .filter((path) => /\.test\.tsx?$/.test(path))
        .filter((path) =>
          /from "(node:fs|[./]+\/source-file-names)"/.test(
            readFileSync(path, "utf8"),
          ),
        );

      expect(scans.length).toBeGreaterThan(0);
      expect(webRun.trim().split(/\s+/)).toEqual([
        "pnpm",
        "test",
        "--project",
        "web",
        ...scans.sort(),
      ]);
    });
  });

  it("runs the apm gate in a checkout that keeps no credential", () => {
    expect(apmJob).toContain('pnpm apm:gate --role "$APM_ROLE"');
    expect(apmJob).toContain("persist-credentials: false");
  });

  it("gives the ceiling leg a floor apm, so the upgrade canary runs", () => {
    const step = apmJob
      ?.split(/\n {6}- /)
      .find((each) => each.startsWith("name: Install the floor apm first\n"));
    expect(step).toContain("if: matrix.role == 'ceiling'");
    expect(apmJob).toMatch(
      /name: Install the floor apm first\n[\s\S]*name: Install apm \$/,
    );
    expect(step).toContain("node scripts/apm-range.mjs . floor");
    expect(step).toContain(
      'echo "MAESTRO_FLOOR_APM=$RUNNER_TEMP/apm-floor/bin/apm" >> "$GITHUB_ENV"',
    );
  });

  it("downloads the apm installer once and retries an error page", () => {
    expect(apmJob?.match(/aka\.ms\/apm-unix/g)).toHaveLength(1);
    expect(apmJob).toContain(
      'curl -fsSL --retry 5 --retry-all-errors -o "$RUNNER_TEMP/apm-install.sh"',
    );
  });

  it("fetches main, which the gate compares each capture against", () => {
    expect(apmJob).toContain("+refs/heads/main:refs/remotes/origin/main");
  });
});

describe("the browser-check workflow", () => {
  it("fails while the pull request carries needs-browser-check, and reruns when the label goes", () => {
    expect(browserCheckWorkflow).toContain(
      "types: [opened, reopened, synchronize, labeled, unlabeled]",
    );
    expect(browserCheckWorkflow).toContain(
      "NEEDS_CHECK: $" +
        "{{ contains(github.event.pull_request.labels.*.name, 'needs-browser-check') }}",
    );
    expect(browserCheckWorkflow).toMatch(
      /if \[ "\$NEEDS_CHECK" = true \]; then\n[^\n]*\n\s+exit 1/,
    );
    expect(browserCheckWorkflow).not.toMatch(token);
  });
});

describe("every workflow's pnpm", () => {
  const files = [
    ...readdirSync(".github/workflows").map(
      (name) => `.github/workflows/${name}`,
    ),
    ".github/actions/setup/action.yml",
  ];

  it.each(files)(
    "%s runs pnpm from the project it installs, so pnpm reads that project's version",
    (path) => {
      expect(readFileSync(path, "utf8")).not.toMatch(/pnpm --dir/);
    },
  );

  it.each(files)("%s works on a machine without Corepack", (path) => {
    expect(readFileSync(path, "utf8")).not.toMatch(/corepack/i);
  });

  it.each(files)("%s pins every action to a commit", (path) => {
    const actions = [
      ...readFileSync(path, "utf8").matchAll(/uses: (?!\.\/)(.+)/g),
    ].map(([, action]) => action);
    for (const action of actions)
      expect(action).toMatch(/^[^@\s]+@[0-9a-f]{40} # v\d+\.\d+\.\d+$/);
  });

  it.each(files)(
    "%s takes the pnpm version from packageManager, not from a second place",
    (path) => {
      const steps = readFileSync(path, "utf8")
        .split(/\n {4,6}- /)
        .filter((step) => step.includes("uses: pnpm/setup@"));
      for (const step of steps) {
        expect(step).not.toMatch(/\bversion:/);
        expect(step).toContain("install: false");
        expect(step).toContain("node-version-file: false");
      }
    },
  );
});
