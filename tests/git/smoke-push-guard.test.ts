import { execFile, execFileSync, spawn } from "node:child_process";
import { once } from "node:events";
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  realpathSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { promisify } from "node:util";
import { beforeEach, describe, expect, it, onTestFinished, vi } from "vitest";
import { gitOptions } from "../../packages/core/src/git/non-interactive";
import { guardGitPushes } from "../../scripts/smoke-push-guard.mjs";

const run = promisify(execFile);
const BRANCH = "refs/heads/maestro/tdd";

let sandbox: string;
let outside: string;

const git = (cwd: string, ...args: string[]) =>
  execFileSync("git", ["-C", cwd, ...args], {
    encoding: "utf8",
    stdio: ["ignore", "pipe", "ignore"],
  }).trim();

const branchesOf = (bare: string) =>
  git(bare, "for-each-ref", "--format=%(refname)").split("\n").filter(Boolean);

function bareIn(folder: string) {
  const bare = join(folder, "harness.git");
  git(folder, "init", "-q", "--bare", "-b", "main", bare);
  return bare;
}

function cloneWithOneCommit() {
  const clone = join(sandbox, "clone");
  git(sandbox, "init", "-q", "-b", "main", clone);
  writeFileSync(join(clone, "SKILL.md"), "a skill\n");
  git(clone, "add", "-A");
  git(
    clone,
    "-c",
    "user.name=T",
    "-c",
    "user.email=t@example.invalid",
    "commit",
    "-qm",
    "one",
  );
  return clone;
}

async function httpRemote(root: string) {
  const execPath = git(root, "--exec-path");
  const requests: string[] = [];
  const server = createServer((request, response) => {
    requests.push(`${request.method} ${request.url}`);
    const url = new URL(request.url ?? "/", "http://localhost");
    const backend = spawn("git", ["http-backend"], {
      env: {
        ...process.env,
        GIT_EXEC_PATH: execPath,
        GIT_PROJECT_ROOT: root,
        GIT_HTTP_EXPORT_ALL: "1",
        REMOTE_USER: "operator",
        REQUEST_METHOD: request.method,
        PATH_INFO: url.pathname,
        QUERY_STRING: url.search.slice(1),
        CONTENT_TYPE: request.headers["content-type"] ?? "",
        HTTP_CONTENT_ENCODING: String(
          request.headers["content-encoding"] ?? "",
        ),
        GIT_PROTOCOL: String(request.headers["git-protocol"] ?? ""),
      },
      stdio: ["pipe", "pipe", "ignore"],
    });
    request.pipe(backend.stdin);
    const chunks: Buffer[] = [];
    backend.stdout.on("data", (chunk) => chunks.push(chunk));
    backend.on("close", () => {
      const answer = Buffer.concat(chunks);
      const end = answer.indexOf("\r\n\r\n");
      for (const line of answer.subarray(0, end).toString().split("\r\n")) {
        const [name = "", value = ""] = line.split(": ");
        if (name === "Status") response.statusCode = Number.parseInt(value, 10);
        else if (name !== "") response.setHeader(name, value);
      }
      response.end(answer.subarray(end + 4));
    });
  });
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  onTestFinished(() => void server.close());
  const { port } = server.address() as AddressInfo;
  return { url: `http://127.0.0.1:${port}/harness.git`, requests };
}

const fileAddress = (path: string) => pathToFileURL(path).href;

const asTheServerDoes = (cwd: string, ...args: string[]) =>
  run("git", ["-C", cwd, ...args], gitOptions());

const pushed = (clone: string, remote: string) =>
  asTheServerDoes(clone, "push", remote, `HEAD:${BRANCH}`);

function guardThisProcess() {
  const env = { ...process.env };
  guardGitPushes(env, { sandboxDir: sandbox });
  for (const [name, value] of Object.entries(env))
    if (process.env[name] !== value) vi.stubEnv(name, value);
}

beforeEach(() => {
  const root = realpathSync(mkdtempSync(join(tmpdir(), "smoke push ")));
  onTestFinished(() =>
    rmSync(root, { recursive: true, force: true, maxRetries: 5 }),
  );
  sandbox = join(root, "sandbox");
  outside = join(root, "outside");
  mkdirSync(sandbox);
  mkdirSync(outside);
});

describe("a git push from a smoke run", () => {
  it.each([
    ["path", (bare: string) => bare],
    ["file address", (bare: string) => fileAddress(bare)],
    [
      "file address without .git",
      (bare: string) => fileAddress(bare).replace(/\.git$/, ""),
    ],
  ])(
    "lands in a repository inside the sandbox by %s",
    async (_form, address) => {
      const clone = cloneWithOneCommit();
      const bare = bareIn(sandbox);
      guardThisProcess();
      await pushed(clone, address(bare));
      expect(branchesOf(bare)).toEqual([BRANCH]);
    },
  );

  it("never reaches an http remote, which it can still fetch from", async () => {
    const clone = cloneWithOneCommit();
    const bare = bareIn(outside);
    git(bare, "config", "http.receivepack", "true");
    const remote = await httpRemote(outside);
    await pushed(clone, remote.url);
    expect(branchesOf(bare)).toEqual([BRANCH]);
    git(bare, "update-ref", "-d", BRANCH);
    git(clone, "push", "-q", bare, "HEAD:refs/heads/main");

    guardThisProcess();
    remote.requests.length = 0;
    await expect(pushed(clone, remote.url)).rejects.toThrow(
      "[smoke] git push stops in the sandbox",
    );
    expect(branchesOf(bare)).toEqual(["refs/heads/main"]);
    expect(remote.requests.join("\n")).not.toContain("receive-pack");

    await asTheServerDoes(clone, "fetch", remote.url, "main");
    await asTheServerDoes(
      clone,
      "-c",
      "protocol.version=0",
      "fetch",
      remote.url,
      "main",
    );
    const { stdout } = await asTheServerDoes(clone, "ls-remote", remote.url);
    expect(stdout).toContain("refs/heads/main");
    await asTheServerDoes(sandbox, "clone", "-q", remote.url, "from-http");
    expect(existsSync(join(sandbox, "from-http", "SKILL.md"))).toBe(true);
  });

  it.each([
    ["remote.origin.pushurl", (url: string) => url],
    [
      "pushInsteadOf",
      (url: string) => [`url.${url}.pushInsteadOf`, "https://github.com/me/h"],
    ],
    [
      "insteadOf",
      (url: string) => [`url.${url}.insteadOf`, "https://github.com/me/h"],
    ],
  ])(
    "is stopped when the repository's own %s names the remote",
    async (name, setting) => {
      const clone = cloneWithOneCommit();
      const bare = bareIn(outside);
      git(bare, "config", "http.receivepack", "true");
      const remote = await httpRemote(outside);
      git(clone, "remote", "add", "origin", "https://github.com/me/h");
      const value = setting(remote.url);
      if (typeof value === "string") git(clone, "config", name, value);
      else git(clone, "config", ...value);
      guardThisProcess();

      await expect(pushed(clone, "origin")).rejects.toThrow(
        "[smoke] git push stops in the sandbox",
      );
      expect(branchesOf(bare)).toEqual([]);
    },
  );

  it("never reaches a folder outside the sandbox, by path or file address", async () => {
    const clone = cloneWithOneCommit();
    const bare = bareIn(outside);
    guardThisProcess();
    for (const remote of [
      bare,
      bare.replace(/\.git$/, ""),
      fileAddress(bare),
      fileAddress(bare).replace(/\.git$/, ""),
    ])
      await expect(pushed(clone, remote)).rejects.toThrow(
        "[smoke] git push stops in the sandbox",
      );
    expect(branchesOf(bare)).toEqual([]);
  });

  it("starts no ssh, which a fetch still does", async () => {
    const clone = cloneWithOneCommit();
    const calls = join(outside, "ssh-calls.log");
    const programs = join(outside, "bin");
    mkdirSync(programs);
    writeFileSync(
      join(programs, "ssh"),
      `#!/bin/sh\necho "$@" >> "${calls.replaceAll("\\", "/")}"\nexit 1\n`,
      { mode: 0o755 },
    );
    const env = { ...process.env };
    guardGitPushes(env, { sandboxDir: sandbox, ssh: join(programs, "ssh") });
    for (const [name, value] of Object.entries(env))
      if (process.env[name] !== value) vi.stubEnv(name, value);

    for (const remote of ["git@host.invalid:me/h", "ssh://host.invalid/me/h"]) {
      await expect(pushed(clone, remote)).rejects.toThrow(
        "[smoke] git push stops in the sandbox",
      );
      expect(existsSync(calls)).toBe(false);
    }
    await expect(
      asTheServerDoes(clone, "fetch", "git@host.invalid:me/h"),
    ).rejects.toThrow();
    expect(readFileSync(calls, "utf8")).toContain("git-upload-pack 'me/h'");
  });

  it("fetches over ssh with the computer's own ssh", async () => {
    const clone = cloneWithOneCommit();
    guardThisProcess();
    await expect(
      asTheServerDoes(clone, "fetch", "ssh://127.0.0.1:1/me/h"),
    ).rejects.toThrow(/connect to host 127\.0\.0\.1 port 1/);
  });

  it.each(["git://127.0.0.1:1/h", "ext::sh -c true"])(
    "is refused by git itself over %s, whatever the repository allows",
    async (remote) => {
      const clone = cloneWithOneCommit();
      git(clone, "config", "protocol.allow", "always");
      guardThisProcess();
      await expect(pushed(clone, remote)).rejects.toThrow(/not allowed/);
    },
  );

  it("keeps the run from starting when git ignores the guard", () => {
    const env: NodeJS.ProcessEnv = { ...process.env };
    expect(() =>
      guardGitPushes(env, { sandboxDir: sandbox, node: "/no/such/node" }),
    ).toThrow("git pushes are not guarded");
  });
});
