import { execFileSync, spawnSync } from "node:child_process";
import { mkdirSync, realpathSync, writeFileSync } from "node:fs";
import { delimiter, join, posix, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { PUSH_REFUSAL } from "./smoke-git-transport.mjs";

const transport = fileURLToPath(
  new URL("./smoke-git-transport.mjs", import.meta.url),
);
const ALLOWED_PROTOCOLS = "file:http:https:ssh";
const NOWHERE = "push-guard.invalid/harness.git";

const forShell = (path) =>
  `"${path
    .split(sep)
    .join(posix.sep)
    .replace(/[\\"$`]/g, "\\$&")}"`;

const DRIVE_PATH =
  process.platform === "win32"
    ? `case "$1" in /[A-Za-z]:*) set -- "\${1#/}";; esac\n`
    : "";

const FIND_SSH = `IFS=:
for dir in $PATH; do
  if [ -x "$dir/ssh" ] && [ ! -e "$dir/git-remote-https" ]; then exec "$dir/ssh" "$@"; fi
done
exit 127`;

function placeTransports(bin, { sandboxDir, node, ssh, execPath }) {
  mkdirSync(bin, { recursive: true });
  const place = (name, body) =>
    writeFileSync(
      join(bin, name),
      `#!/bin/sh\nexport MSYS2_ARG_CONV_EXCL='*'\n${body}\n`,
      { mode: 0o755 },
    );
  const ask = (...args) =>
    [forShell(node), forShell(transport), ...args, '"$@"'].join(" ");
  for (const name of ["git-remote-http", "git-remote-https"])
    place(name, `exec ${ask("remote", forShell(join(execPath, name)))}`);
  place(
    "ssh",
    `${ask("ssh")} || exit 1\n${ssh === undefined ? FIND_SSH : `exec ${forShell(ssh)} "$@"`}`,
  );
  place(
    "git-receive-pack",
    `${DRIVE_PATH}${ask("receive-pack", forShell(realpathSync(sandboxDir)))} || exit 1\nexec git receive-pack "$@"`,
  );
}

function unguardedAddress(env, sandboxDir) {
  const probe = join(sandboxDir, "push-probe");
  execFileSync("git", ["init", "-q", probe], { env, stdio: "ignore" });
  const outside = `${realpathSync(sandboxDir)}-push-guard-probe.git`;
  return [
    `https://${NOWHERE}`,
    `http://${NOWHERE}`,
    `ssh://${NOWHERE}`,
    outside,
  ].find((address) => {
    const { stderr } = spawnSync(
      "git",
      ["-C", probe, "push", address, ":refs/heads/probe"],
      {
        encoding: "utf8",
        env: {
          ...env,
          GIT_SSH_COMMAND: "ssh -oBatchMode=yes",
          GIT_TERMINAL_PROMPT: "0",
        },
        timeout: 30_000,
        windowsHide: true,
      },
    );
    return !stderr?.includes(PUSH_REFUSAL);
  });
}

export function guardGitPushes(
  env,
  { sandboxDir, node = process.execPath, ssh },
) {
  const execPath = execFileSync("git", ["--exec-path"], {
    encoding: "utf8",
    env,
  }).trim();
  const bin = join(sandboxDir, "git-transports");
  placeTransports(bin, { sandboxDir, node, ssh, execPath });
  const pathName =
    Object.keys(env).find((name) => name.toUpperCase() === "PATH") ?? "PATH";
  env[pathName] = `${env[pathName]}${delimiter}${execPath}`;
  env.GIT_EXEC_PATH = realpathSync(bin);
  env.GIT_ALLOW_PROTOCOL = ALLOWED_PROTOCOLS;
  const address = unguardedAddress(env, sandboxDir);
  if (address !== undefined)
    throw new Error(
      `git pushes are not guarded: one to ${address} got through`,
    );
}
