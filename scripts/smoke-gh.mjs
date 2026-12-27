// The `gh` a smoke cockpit runs: reads reach GitHub, pull-request writes stop
// here. Smoke pushes land in a local copy, so a write would only act on the
// real fixture repository with the operator's login.
import { spawnSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";

const WRITES = new Set(["create", "edit", "close", "reopen", "merge"]);

/** The line to print when `args` would write to GitHub, else null. */
export function ghWriteRefusal(args) {
  const [command, subcommand] = args;
  if (command === "pr" && WRITES.has(subcommand))
    return `[smoke] gh ${command} ${subcommand} stops in the sandbox, so GitHub sees no write.`;
  return null;
}

export const ghPullsPath = (sandboxDir) => join(sandboxDir, "gh-pulls.json");

const BRANCH_FIELD = /^(b\d+)=(.*)$/s;

export function cannedPullRead(args, pullsFile) {
  const [command, subcommand] = args;
  if (command !== "api" || subcommand !== "graphql") return null;
  if (pullsFile === undefined || !existsSync(pullsFile)) return null;
  const pulls = JSON.parse(readFileSync(pullsFile, "utf8"));
  const asked = args.flatMap((arg) => {
    const field = BRANCH_FIELD.exec(arg);
    return field === null ? [] : [[field[1], field[2]]];
  });
  const repository = Object.fromEntries(
    asked.map(([alias, branch]) => [
      alias,
      {
        pageInfo: { hasNextPage: false },
        nodes: pulls.filter((pull) => pull.headRefName === branch),
      },
    ]),
  );
  return JSON.stringify({ data: { repository } });
}

export const GUARD_QUESTION = "maestro-smoke-guard";
export const GUARD_ANSWER = "[smoke] this gh is the sandbox's guard";

export function runSmokeGh(args) {
  if (args[0] === GUARD_QUESTION) {
    console.log(GUARD_ANSWER);
    process.exit(0);
  }
  const refusal = ghWriteRefusal(args);
  if (refusal !== null) {
    console.error(refusal);
    process.exit(1);
  }
  const canned = cannedPullRead(args, process.env.MAESTRO_SMOKE_GH_PULLS);
  if (canned !== null) {
    process.stdout.write(canned);
    process.exit(0);
  }
  const realGh = process.env.MAESTRO_SMOKE_REAL_GH;
  if (!realGh) {
    console.error("[smoke] MAESTRO_SMOKE_REAL_GH is not set.");
    process.exit(1);
  }
  const result = spawnSync(realGh, args, {
    stdio: "inherit",
    windowsHide: true,
  });
  process.exit(result.status ?? 1);
}

if (
  process.argv[1] !== undefined &&
  import.meta.url === pathToFileURL(process.argv[1]).href
)
  runSmokeGh(process.argv.slice(2));
