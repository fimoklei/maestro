import { execFileSync } from "node:child_process";
import { readdirSync, realpathSync, rmSync } from "node:fs";
import { release as osRelease } from "node:os";
import { basename, dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import {
  browserSession,
  requireCockpit,
  runBrowserCheck,
} from "./browser-check.mjs";
import {
  addToLatestRelease,
  cloneFixtureHarness,
  FIXTURE_ORIGIN,
  FIXTURE_RELEASES,
  publishFixtureRelease,
} from "./fixture-harness.mjs";
import { scenarioPaths } from "./smoke-scenarios.mjs";

const TAG = "smoke:connect-time";
const RUNS = 5;
const ADDED_SKILLS = 36;
const ADDED_PROMPTS = 12;
const BODY = "Read the change, name what it does and say what is missing.\n";
const PARTS = ["connected", "skills", "prompts", "total"];

export function spread(values) {
  const sorted = values.toSorted((a, b) => a - b);
  const middle = (sorted.length - 1) / 2;
  return {
    median: (sorted[Math.floor(middle)] + sorted[Math.ceil(middle)]) / 2,
    min: sorted[0],
    max: sorted.at(-1),
  };
}

function numbered(count, name) {
  return Array.from(
    { length: count },
    (_, index) => `${name}-${String(index + 1).padStart(2, "0")}`,
  );
}

function harnessFiles() {
  const text = (name) =>
    `---\nname: ${name}\ndescription: Do the work of ${name}.\n---\n\n${BODY.repeat(80)}`;
  return Object.fromEntries([
    ...numbered(ADDED_SKILLS, "sample-skill").map((name) => [
      `.apm/skills/${name}/SKILL.md`,
      text(name),
    ]),
    ...numbered(ADDED_PROMPTS, "sample-prompt").map((name) => [
      `.maestro/prompts/${name}.md`,
      text(name).replace(/^name: .*\n/m, ""),
    ]),
  ]);
}

async function connectInPage({ source, skills, prompts }) {
  const frame = () => new Promise(requestAnimationFrame);
  const named = (selector, name) =>
    [...document.querySelectorAll(selector)].find(
      (element) => element.textContent.trim() === name,
    );
  const readable = (element) => {
    for (let at = element; at; at = at.parentElement)
      if (getComputedStyle(at).opacity !== "1") return false;
    return element !== undefined;
  };
  const listed = (names) => () => {
    const cells = new Map(
      [...document.querySelectorAll("main tbody tr *")].map((element) => [
        element.textContent.trim(),
        element,
      ]),
    );
    return names.every((name) => readable(cells.get(name)));
  };
  const reached = async (what, holds) => {
    const deadline = performance.now() + 20_000;
    while (!holds()) {
      if (performance.now() > deadline)
        throw new Error(`${what} did not show within 20 s`);
      await frame();
    }
    await frame();
    return performance.now();
  };

  const field = document.querySelector("form input");
  Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set.call(
    field,
    source,
  );
  field.dispatchEvent(new Event("input", { bubbles: true }));
  await frame();

  const pressed = performance.now();
  named("form button", "Connect Harness").click();
  const connected = await reached("Harness connected", () =>
    readable(named("button", "Continue to Skills")),
  );
  named("button", "Continue to Skills").click();
  const skillsShown = await reached("Skills", listed(skills));
  [...document.querySelectorAll("nav button")]
    .find((button) => button.textContent.startsWith("Prompts"))
    .click();
  const promptsShown = await reached("Prompts", listed(prompts));
  return {
    connected: connected - pressed,
    skills: skillsShown - connected,
    prompts: promptsShown - skillsShown,
    total: promptsShown - pressed,
  };
}

function prepareHarness(paths) {
  addToLatestRelease({ workDir: paths.work, files: harnessFiles() });
  publishFixtureRelease({
    workDir: paths.work,
    bareDir: paths.bare,
    release: FIXTURE_RELEASES.at(-1),
  });
  return {
    skills: readdirSync(join(paths.work, ".apm", "skills")),
    prompts: readdirSync(join(paths.work, ".maestro", "prompts")).map((file) =>
      basename(file, ".md"),
    ),
  };
}

function disconnected(paths) {
  for (const left of [
    join(paths.sandboxDir, "config.json"),
    join(paths.sandboxDir, "harnesses"),
    paths.clone,
  ])
    rmSync(left, { recursive: true, force: true, maxRetries: 20 });
}

function cloneByHand({ bare, clone }) {
  cloneFixtureHarness({ bareDir: bare, cloneDir: clone });
  return clone;
}

function stop(message) {
  console.error(`[${TAG}] ${message}`);
  process.exit(1);
}

const row = (cells) => cells.map((cell) => String(cell).padStart(10)).join("");

function print(route, runs) {
  console.log(`\nconnect by ${route}, in ms\n${row(["run", ...PARTS])}`);
  for (const [index, run] of runs.entries())
    console.log(
      row([index + 1, ...PARTS.map((part) => Math.round(run[part]))]),
    );
  for (const figure of ["median", "min", "max"])
    console.log(
      row([
        figure,
        ...PARTS.map((part) =>
          Math.round(spread(runs.map((run) => run[part]))[figure]),
        ),
      ]),
    );
}

function main() {
  const root = join(dirname(fileURLToPath(import.meta.url)), "..");
  try {
    execFileSync(
      process.execPath,
      [join(root, "scripts", "smoke-ready.mjs"), "--scenario", "empty"],
      { stdio: "inherit" },
    );
  } catch {
    stop("seeding stopped; start `pnpm smoke` in the background first");
  }
  const paths = scenarioPaths(realpathSync(join(root, ".maestro-sandbox")));
  const names = prepareHarness(paths);
  const commit = execFileSync(
    "git",
    ["-C", root, "rev-parse", "--short", "HEAD"],
    { encoding: "utf8" },
  ).trim();

  return runBrowserCheck(
    TAG,
    browserSession("connect-time"),
    async ({ browse, fail }) => {
      const web = await requireCockpit();
      const time = (source) => {
        browse("open", `${web}/welcome/connect`);
        browse("wait", "form input");
        browse("wait", "--load", "networkidle");
        const measured = JSON.parse(
          browse(
            "eval",
            `(${connectInPage})(${JSON.stringify({ source, ...names })})`,
          ),
        );
        browse("wait", "--load", "networkidle");
        browse("open", "about:blank");
        return measured;
      };
      const routes = {
        folder: () => cloneByHand(paths),
        URL: () => FIXTURE_ORIGIN.replace(/\.git$/, ""),
      };
      const runs = { folder: [], URL: [] };
      try {
        browse("set", "viewport", "1440", "900");
        for (let run = 0; run <= RUNS; run++)
          for (const [route, sourceOf] of Object.entries(routes)) {
            let source;
            try {
              disconnected(paths);
              source = sourceOf();
            } catch (failure) {
              fail(`could not disconnect the sandbox: ${failure.message}`);
            }
            const measured = time(source);
            if (run > 0) runs[route].push(measured);
          }
      } finally {
        browse("close");
      }
      console.log(
        `[${TAG}] ${names.skills.length} skills, ${names.prompts.length} prompts · commit ${commit} · ${process.platform} ${osRelease()} · node ${process.version}; one run per route before these warmed the cockpit up`,
      );
      for (const [route, measured] of Object.entries(runs))
        print(route, measured);
    },
  );
}

if (process.argv[1] === fileURLToPath(import.meta.url)) await main();
