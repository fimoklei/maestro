import { readdirSync, readFileSync } from "node:fs";
import { posix } from "node:path";
import ts from "typescript-6";
import { describe, expect, it } from "vitest";
import { parse } from "yaml";
import { touchesApm } from "../../scripts/apm-lane.mjs";
import { pathsOf } from "../../scripts/lib/rule-paths.mjs";

const workflow = readFileSync(".github/workflows/ci.yml", "utf8");
const retryWorkflow = readFileSync(".github/workflows/apm-retry.yml", "utf8");
const watchWorkflow = readFileSync(".github/workflows/main-watch.yml", "utf8");
const browserCheckWorkflow = readFileSync(
  ".github/workflows/browser-check.yml",
  "utf8",
);
const jobsSection = workflow.slice(workflow.indexOf("\njobs:\n"));
const jobs = new Map<string, string>(
  [
    ...jobsSection.matchAll(
      /\n {2}([\w-]+):\n([\s\S]*?)(?=\n {2}[\w-]+:\n|$)/g,
    ),
  ].map(([, name = "", body = ""]) => [name, body]),
);
const apmJob = jobs.get("apm");
const scopeJob = jobs.get("apm-scope") ?? "";
const heldBumpJob = jobs.get("apm-held-bump") ?? "";
const fixturesJob = jobs.get("apm-fixtures") ?? "";
const botCommitsJob = jobs.get("apm-bot-commits") ?? "";
const token =
  /secrets\.|github\.token|GITHUB_TOKEN|GH_TOKEN|GITHUB_APM_PAT|: write/;

const relativeImportsOf = (path: string) =>
  ts
    .preProcessFile(readFileSync(path, "utf8"))
    .importedFiles.map(({ fileName }) => fileName)
    .filter((specifier) => specifier.startsWith("."))
    .map((specifier) => posix.join(posix.dirname(path), specifier))
    .map((file) => (posix.extname(file) === "" ? `${file}.ts` : file));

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

  it.each([
    "packages/core/src/deploy/apm-cli-driver.ts",
    "scripts/apm-gate.mjs",
    "scripts/capture-apm-fixtures.mjs",
    "scripts/apm-record.mjs",
    "scripts/apm-recording.mjs",
    ...readdirSync("tests/integration")
      .filter((name) => /^apm-.*canary\.test\.ts$/.test(name))
      .map((name) => `tests/integration/${name}`),
  ])("run the apm lane for every file %s imports", (path) => {
    expect(
      relativeImportsOf(path).filter((file) => !touchesApm([file], patterns)),
    ).toEqual([]);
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

  it("has verify read the result of every job but the held-bump report", () => {
    const verify = jobs.get("verify") ?? "";
    const parsedJobs = parse(workflow).jobs;
    const needed: string[] = parsedJobs.verify.needs;

    expect(needed.toSorted()).toEqual(
      Object.keys(parsedJobs)
        .filter((name) => !["verify", "apm-held-bump"].includes(name))
        .sort(),
    );
    for (const name of needed)
      expect(verify).toContain(`{{ needs.${name}.result }}`);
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
    const scriptJobs = [...jobs.values(), retryWorkflow, watchWorkflow].filter(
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
      "needs: [checks, lint-windows, test, test-windows, test-windows-git, apm-scope, apm, apm-fixtures, apm-bot-commits]",
    );
    expect(jobs.get("verify")).toContain(
      '[ "$BOT_COMMITS_RESULT" = success ] || [ "$BOT_COMMITS_RESULT" = skipped ]',
    );
  });

  it("runs every Linux test job with a temporary folder that is reached through a link", () => {
    const testCommand = /pnpm (test|apm:gate)\b|\bvitest\b/;
    const linuxTestJobs = [...jobs].filter(
      ([, body]) => /runs-on: ubuntu-/.test(body) && testCommand.test(body),
    );
    expect(linuxTestJobs.map(([name]) => name)).toEqual(["test", "apm"]);
    for (const [, body] of linuxTestJobs) {
      const beforeTheTests = body.slice(0, body.search(testCommand));
      expect(beforeTheTests).toMatch(
        /\n {6}- name: .+\n {8}run: \|\n {10}mkdir "\$RUNNER_TEMP\/real-tmp"\n {10}ln -s "\$RUNNER_TEMP\/real-tmp" "\$RUNNER_TEMP\/linked-tmp"\n {10}echo "TMPDIR=\$RUNNER_TEMP\/linked-tmp" >> "\$GITHUB_ENV"\n/,
      );
      expect(body.match(/\bTMPDIR\b/g)).toHaveLength(1);
    }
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

  describe("its Windows tests", () => {
    const windowsTests = jobs.get("test-windows") ?? "";
    const webRun =
      (jobs.get("lint-windows") ?? "").match(/run: >-((?:\n {10}.*)+)/)?.[1] ??
      "";

    it("fail verify when they fail", () => {
      expect(windowsTests).toContain("runs-on: windows-latest");
      expect(windowsTests).not.toMatch(/\bif:|continue-on-error/);
      expect(jobs.get("verify")).toMatch(/needs:[^\n]*\btest-windows\b/);
      expect(jobs.get("verify")).toMatch(
        /\n\s+RESULTS: .*needs\.test-windows\.result/,
      );
    });

    it("run the whole core and integration lanes, split over parallel jobs", () => {
      expect(windowsTests).toContain("fail-fast: false");
      expect(windowsTests).toContain("shard: [1/2, 2/2]\n");
      expect(windowsTests).toMatch(
        /\n\s+run: pnpm test --project core --project integration --shard \$\{\{ matrix\.shard \}\}\n/,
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

  describe("its Windows git tests", () => {
    const gitTests = jobs.get("test-windows-git") ?? "";

    it("run the whole git lane, split over parallel jobs", () => {
      expect(gitTests).toContain("runs-on: windows-latest");
      expect(gitTests).toContain("fail-fast: false");
      expect(gitTests).toContain("shard: [1/6, 2/6, 3/6, 4/6, 5/6, 6/6]\n");
      expect(gitTests).toMatch(
        /\n\s+run: pnpm test:sampled --project git --shard \$\{\{ matrix\.shard \}\}\n/,
      );
    });

    it("put temporary files on the work drive before they start", () => {
      const beforeTheTests = gitTests.slice(0, gitTests.indexOf("pnpm test"));
      expect(beforeTheTests).toContain('mkdir "$RUNNER_TEMP/t"\n');
      for (const name of ["TEMP", "TMP"])
        expect(beforeTheTests).toContain(
          `echo "${name}=$RUNNER_TEMP\\\\t" >> "$GITHUB_ENV"\n`,
        );
    });

    it("fail verify when they fail", () => {
      expect(gitTests).not.toMatch(/\bif:|continue-on-error/);
      expect(jobs.get("verify")).toMatch(/needs:[^\n]*\btest-windows-git\b/);
      expect(jobs.get("verify")).toMatch(
        /\n\s+RESULTS: .*needs\.test-windows-git\.result/,
      );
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

  describe("its apm recording", () => {
    const steps = (apmJob ?? "").split(/\n {6}- /);
    const at = (text: string) => steps.findIndex((step) => step.includes(text));
    const named = at("run: node scripts/apm-recording.mjs\n");
    const restored = at("uses: actions/cache/restore@");
    const gate = at("pnpm apm:gate");
    const saved = at("uses: actions/cache/save@");

    it("is restored before the gate and saved after it, under the key the script names", () => {
      expect(named).toBeGreaterThan(at("name: Check the apm version"));
      expect(steps[named]).toContain(
        "PR_NUMBER: $" + "{{ needs.apm-scope.outputs.pr }}",
      );
      expect(restored).toBeGreaterThan(named);
      expect(gate).toBeGreaterThan(restored);
      expect(saved).toBeGreaterThan(gate);
      for (const step of [steps[restored], steps[saved]]) {
        expect(step).toContain(
          "path: $" + "{{ steps.recording.outputs.file }}",
        );
        expect(step).toContain("key: $" + "{{ steps.recording.outputs.key }}");
        expect(step).not.toContain("restore-keys");
      }
      expect(steps[gate]).toContain('--recording "$RECORDING_FILE"');
    });

    it("is saved after a red gate too, only when it is new and the gate kept it", () => {
      expect(steps[saved]).toMatch(
        /if: always\(\) && steps\.restored\.outputs\.cache-hit != 'true' && hashFiles\(steps\.recording\.outputs\.file\) != ''/,
      );
    });

    it("never fails the job when the cache does", () => {
      expect(steps[restored]).toContain("continue-on-error: true");
      expect(steps[saved]).toContain("continue-on-error: true");
    });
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

describe("every workflow's jobs", () => {
  const ORDINARY_MINUTES = 15;
  const LONGER_MINUTES: Record<string, number> = {
    "ci.yml apm": 150,
    "apm-agent.yml agent": 60,
    "macos-suite.yml macos": 30,
  };
  const limits = Object.fromEntries(
    readdirSync(".github/workflows").flatMap((file) =>
      Object.entries<{ "timeout-minutes"?: number }>(
        parse(readFileSync(`.github/workflows/${file}`, "utf8")).jobs,
      ).map(([name, job]) => [`${file} ${name}`, job["timeout-minutes"]]),
    ),
  );

  it("stop at a time limit, longer only for a job that needs it", () => {
    expect(limits).toEqual({
      ...Object.fromEntries(
        Object.keys(limits).map((job) => [job, ORDINARY_MINUTES]),
      ),
      ...LONGER_MINUTES,
    });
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

  it("installs from the registry, which is faster than unpacking a cached store", () => {
    const setup = readFileSync(".github/actions/setup/action.yml", "utf8");

    expect(setup).toContain("run: pnpm install --frozen-lockfile\n");
    expect(setup).not.toMatch(/actions\/cache|pnpm store/);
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
