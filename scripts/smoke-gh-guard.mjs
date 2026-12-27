import { spawnSync } from "node:child_process";
import {
  accessSync,
  constants,
  copyFileSync,
  mkdirSync,
  realpathSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { delimiter, join } from "node:path";
import { fileURLToPath } from "node:url";
import { GUARD_ANSWER, GUARD_QUESTION, ghPullsPath } from "./smoke-gh.mjs";

const windows = process.platform === "win32";
const guardScript = fileURLToPath(new URL("./smoke-gh.mjs", import.meta.url));
const guardPreload = new URL("./smoke-gh-windows.mjs", import.meta.url).href;

const pathNameIn = (env) =>
  Object.keys(env).find((name) => name.toUpperCase() === "PATH") ?? "PATH";

const COMMANDS = windows ? ["gh.com", "gh.exe"] : ["gh"];

function isProgram(path) {
  try {
    accessSync(path, constants.X_OK);
    return statSync(path).isFile();
  } catch {
    return false;
  }
}

const findRealGh = (env) =>
  (env[pathNameIn(env)] ?? "")
    .split(delimiter)
    .filter((dir) => dir !== "")
    .flatMap((dir) => COMMANDS.map((command) => join(dir, command)))
    .find(isProgram);

const ghIsMissing = (env) =>
  spawnSync("gh", ["--version"], { env, stdio: "ignore", windowsHide: true })
    .error?.code === "ENOENT";

function placeGuard(bin, env, node) {
  mkdirSync(bin, { recursive: true });
  if (!windows) {
    writeFileSync(
      join(bin, "gh"),
      `#!/bin/sh\nexec "${node}" "${guardScript}" "$@"\n`,
      { mode: 0o755 },
    );
    return;
  }
  const guard = join(realpathSync(bin), "gh.exe");
  copyFileSync(node, guard);
  env.MAESTRO_SMOKE_GH = guard;
  env.NODE_OPTIONS = [env.NODE_OPTIONS, `--import=${guardPreload}`]
    .filter(Boolean)
    .join(" ");
}

function guardAnswers(env) {
  const { stdout } = spawnSync("gh", [GUARD_QUESTION], {
    encoding: "utf8",
    env,
    windowsHide: true,
  });
  return stdout?.trim() === GUARD_ANSWER;
}

export function guardGhWrites(env, { sandboxDir, node = process.execPath }) {
  const realGh = findRealGh(env);
  if (realGh === undefined) {
    if (ghIsMissing(env)) return false;
    throw new Error("gh writes are not guarded: gh starts from outside PATH");
  }
  const bin = join(sandboxDir, "bin");
  placeGuard(bin, env, node);
  env.MAESTRO_SMOKE_REAL_GH = realGh;
  env.MAESTRO_SMOKE_GH_PULLS = ghPullsPath(sandboxDir);
  const pathName = pathNameIn(env);
  env[pathName] = `${bin}${delimiter}${env[pathName]}`;
  if (!guardAnswers(env))
    throw new Error("gh writes are not guarded: another gh starts first");
  return true;
}
