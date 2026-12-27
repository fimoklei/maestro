import { spawn } from "node:child_process";
import { existsSync, realpathSync, statSync } from "node:fs";
import { isAbsolute, relative, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";

export const PUSH_REFUSAL =
  "[smoke] git push stops in the sandbox: only a repository inside it receives one.";

const READ_COMMAND =
  /^(?:capabilities|list|option .*|fetch .*|get .*|check-connectivity .*|)$/;
const READ_CONNECTION = /^(?:stateless-)?connect git-upload-(?:pack|archive)$/;
const READ_OVER_SSH = /^git-upload-(?:pack|archive) '[^']*'$/;

function refuse() {
  console.error(PUSH_REFUSAL);
  process.exit(1);
}

function relayReads(realHelper, args) {
  const helper = spawn(realHelper, args, {
    stdio: ["pipe", "inherit", "inherit"],
    windowsHide: true,
  });
  helper.on("error", () => process.exit(1));
  helper.on("exit", (code) => process.exit(code ?? 1));
  helper.stdin.on("error", () => {});

  let waiting = Buffer.alloc(0);
  const onData = (chunk) => {
    waiting = Buffer.concat([waiting, chunk]);
    for (;;) {
      const end = waiting.indexOf("\n");
      if (end === -1) return;
      const command = waiting.subarray(0, end).toString("latin1");
      const connects = READ_CONNECTION.test(command);
      if (!connects && !READ_COMMAND.test(command)) {
        helper.kill();
        refuse();
      }
      helper.stdin.write(waiting.subarray(0, end + 1));
      waiting = waiting.subarray(end + 1);
      if (!connects) continue;
      process.stdin.off("data", onData);
      helper.stdin.write(waiting);
      process.stdin.pipe(helper.stdin);
      return;
    }
  };
  process.stdin.on("data", onData);
  process.stdin.on("end", () => helper.stdin.end());
}

function isInside(folder, path) {
  const below = relative(folder, realpathSync(path));
  return below !== ".." && !below.startsWith(`..${sep}`) && !isAbsolute(below);
}

function receivesInside(sandboxDir, path) {
  const places = [`${path}/.git`, path, `${path}.git/.git`, `${path}.git`]
    .map((place) => resolve(place))
    .filter(existsSync);
  return (
    places.length > 0 &&
    places.every(
      (place) =>
        statSync(place).isDirectory() &&
        isInside(realpathSync(sandboxDir), place),
    )
  );
}

const [kind, ...rest] = process.argv.slice(2);
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  if (kind === "remote") relayReads(rest[0], rest.slice(1));
  else if (kind === "ssh") {
    if (!READ_OVER_SSH.test(rest.at(-1) ?? "")) refuse();
  } else if (kind === "receive-pack") {
    if (rest.length !== 2 || !receivesInside(rest[0], rest[1])) refuse();
  } else refuse();
}
