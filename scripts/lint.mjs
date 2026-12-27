import { spawn } from "node:child_process";
import { availableParallelism } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const guard = (name) => ({ name, args: [`scripts/${name}.mjs`] });

export const LINT_STEPS = [
  {
    name: "biome",
    args: [
      "node_modules/@biomejs/biome/bin/biome",
      "check",
      "--error-on-warnings",
      ".",
    ],
  },
  guard("comment-guard"),
  guard("comment-ratchet"),
  {
    name: "knip",
    args: ["scripts/knip.mjs", "--production", "--include", "exports,types"],
  },
  guard("copy-catalogue-ratchet"),
  guard("copy-guard"),
  guard("typed-response-ratchet"),
  guard("design-guard"),
  guard("copy-separator-ratchet"),
  guard("copy-literal-ratchet"),
  guard("private-name-guard"),
  guard("rules-guard"),
  guard("copy-duplicate-ratchet"),
  guard("doc-paths-guard"),
  guard("impeccable-guard"),
];

const STEPS_AT_ONCE = Math.min(4, availableParallelism());

const runStep = (root, { name, args }) =>
  new Promise((done) => {
    const child = spawn(process.execPath, args, {
      cwd: root,
      stdio: ["ignore", "pipe", "pipe"],
    });
    let output = "";
    for (const stream of [child.stdout, child.stderr]) {
      stream.setEncoding("utf8");
      stream.on("data", (text) => {
        output += text;
      });
    }
    child.on("error", (error) =>
      done({ name, exitCode: 1, output: `${error.message}\n` }),
    );
    child.on("close", (code) => done({ name, exitCode: code ?? 1, output }));
  });

export async function runSteps({ root, steps, limit }) {
  const results = [];
  const waiting = [...steps.entries()];
  const work = async () => {
    for (let next = waiting.shift(); next; next = waiting.shift()) {
      const [index, step] = next;
      results[index] = await runStep(root, step);
    }
  };
  await Promise.all(Array.from({ length: limit }, work));
  return results;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const results = await runSteps({
    root: join(dirname(fileURLToPath(import.meta.url)), ".."),
    steps: LINT_STEPS,
    limit: STEPS_AT_ONCE,
  });
  const failed = results.filter(({ exitCode }) => exitCode !== 0);
  for (const { name, exitCode, output } of failed) {
    console.log(`--- ${name} failed (exit ${exitCode}) ---\n${output}`);
  }
  console.log(
    failed.length === 0
      ? `lint: ${results.length} steps passed`
      : `lint: ${failed.length} of ${results.length} steps failed: ${failed.map(({ name }) => name).join(", ")}`,
  );
  process.exitCode = failed.length === 0 ? 0 : 1;
}
