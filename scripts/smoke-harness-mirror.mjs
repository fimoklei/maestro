import { execFileSync } from "node:child_process";
import { rmSync } from "node:fs";
import { redirectEnv } from "./fixture-harness.mjs";
import { NO_BACKGROUND_GIT } from "./lib/git-config-env.mjs";

const FETCHED = "refs/smoke-mirror";
const ORIGIN_TIMEOUT_MS = 60_000;
const GITHUB = /^(?:https:\/\/|ssh:\/\/git@|git@)github\.com[/:](.+)$/;

const git = (cwd, args, options = {}) =>
  execFileSync("git", ["-C", cwd, ...args], {
    encoding: "utf8",
    env: { ...process.env, GIT_TERMINAL_PROMPT: "0" },
    stdio: ["ignore", "pipe", "ignore"],
    windowsHide: true,
    ...options,
  }).trim();

function answerOf(cwd, args, options) {
  try {
    return git(cwd, args, options);
  } catch {
    return null;
  }
}

function addressesOf(origin) {
  const address = origin.replace(/\/+$/, "").replace(/\.git$/, "");
  const ownerRepo = GITHUB.exec(address)?.[1];
  return ownerRepo === undefined
    ? [address]
    : [
        `https://github.com/${ownerRepo}`,
        `git@github.com:${ownerRepo}`,
        `ssh://git@github.com/${ownerRepo}`,
      ];
}

function readOrigin(clone) {
  return (
    answerOf(
      clone,
      [
        "fetch",
        "-q",
        "--no-tags",
        "--refmap=",
        "origin",
        `+refs/heads/*:${FETCHED}/heads/*`,
        `+refs/tags/*:${FETCHED}/tags/*`,
      ],
      { timeout: ORIGIN_TIMEOUT_MS },
    ) !== null
  );
}

function forgetFetched(clone) {
  const refs = git(clone, ["for-each-ref", "--format=%(refname)", FETCHED]);
  for (const ref of refs.split("\n").filter(Boolean))
    git(clone, ["update-ref", "-d", ref]);
}

export function mirrorHarness({ clone, bareDir, env }) {
  const origin = answerOf(clone, ["config", "--get", "remote.origin.url"]);
  if (origin === null || origin === "") return null;

  const answered = readOrigin(clone);
  const defaultBranch =
    answerOf(clone, ["symbolic-ref", "refs/remotes/origin/HEAD"])?.replace(
      "refs/remotes/origin/",
      "",
    ) ?? "main";
  rmSync(bareDir, { recursive: true, force: true });
  git(clone, ["init", "-q", "--bare", "-b", defaultBranch, bareDir]);
  for (const [key, value] of NO_BACKGROUND_GIT)
    git(bareDir, ["config", key, value]);
  git(bareDir, [
    "fetch",
    "-q",
    "--no-tags",
    clone,
    ...(answered
      ? [`+${FETCHED}/heads/*:refs/heads/*`, `+${FETCHED}/tags/*:refs/tags/*`]
      : [
          "+refs/remotes/origin/*:refs/heads/*",
          "^refs/remotes/origin/HEAD",
          "+refs/tags/*:refs/tags/*",
        ]),
  ]);
  forgetFetched(clone);

  return {
    env: redirectEnv(bareDir, addressesOf(origin), env),
    warning: answered
      ? null
      : "the Harness's remote did not answer, so smoke shows it as of your clone's last fetch",
  };
}
