import { type ChildProcess, spawn } from "node:child_process";
import { once } from "node:events";
import {
  existsSync,
  mkdtempSync,
  realpathSync,
  rmSync,
  symlinkSync,
  unlinkSync,
  writeFileSync,
} from "node:fs";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const repo = resolve(import.meta.dirname, "../..");
const vitestCli = join(repo, "node_modules/vitest/vitest.mjs");
const WAITING = "Waiting for a test slot";

let root: string;
let runs: ChildProcess[];

async function freePort() {
  const server = createServer().listen(0, "127.0.0.1");
  await once(server, "listening");
  const address = server.address();
  if (address === null || typeof address === "string") {
    throw new Error("the probe server has no port");
  }
  server.close();
  await once(server, "close");
  return address.port;
}

beforeEach(async () => {
  runs = [];
  root = realpathSync(mkdtempSync(join(tmpdir(), "maestro-test-queue-")));
  symlinkSync(
    join(repo, "node_modules"),
    join(root, "node_modules"),
    "junction",
  );
  writeFileSync(join(root, "package.json"), '{ "type": "module" }');
  const queue = pathToFileURL(join(repo, "scripts/lib/test-slots.mjs")).href;
  writeFileSync(
    join(root, "vitest.config.js"),
    `import { holdTestSlot } from ${JSON.stringify(queue)};
await holdTestSlot({ ports: [${await freePort()}], limitMs: 60_000 });
export default { test: { testTimeout: 60_000 } };
`,
  );
  writeFileSync(
    join(root, "held.test.js"),
    `import { existsSync, writeFileSync } from "node:fs";
import { expect, it, vi } from "vitest";
it("runs until told to finish", async () => {
  writeFileSync("started-" + process.env.RUN_NAME, "");
  await vi.waitUntil(() => existsSync("finish"), { timeout: 50_000 });
  expect(existsSync("finish")).toBe(true);
});
`,
  );
  writeFileSync(
    join(root, "quick.test.js"),
    'import { expect, it } from "vitest";\nit("is quick", () => expect(1).toBe(1));\n',
  );
});

afterEach(async () => {
  writeFileSync(join(root, "finish"), "");
  for (const run of runs) {
    if (run.exitCode === null && run.signalCode === null) {
      run.kill("SIGKILL");
      await once(run, "close");
    }
  }
  unlinkSync(join(root, "node_modules"));
  rmSync(root, { recursive: true, force: true, maxRetries: 20 });
});

function start(name: string, ...args: string[]) {
  return startWith({}, name, ...args);
}

function startWith(
  extraEnv: Record<string, string>,
  name: string,
  ...args: string[]
) {
  const { CI: _ci, MAESTRO_TEST_SLOT: _held, ...env } = process.env;
  const run = spawn(process.execPath, [vitestCli, "run", ...args], {
    cwd: root,
    env: { ...env, ...extraEnv, RUN_NAME: name },
    stdio: ["ignore", "pipe", "pipe"],
  });
  runs.push(run);
  let output = "";
  run.stdout.on("data", (chunk) => {
    output += chunk;
  });
  run.stderr.on("data", (chunk) => {
    output += chunk;
  });
  const until = (reached: () => boolean) =>
    vi.waitFor(() => expect(reached(), output).toBe(true), {
      timeout: 30_000,
    });
  const hasStarted = () => existsSync(join(root, `started-${name}`));
  return {
    run,
    hasStarted,
    started: () => until(hasStarted),
    waiting: () => until(() => output.includes(WAITING)),
    said: () => output,
  };
}

describe("test runs that share one computer", { timeout: 90_000 }, () => {
  it("holds a second full run until the first is done", async () => {
    const first = start("first");
    await first.started();

    const second = start("second");
    await second.waiting();
    expect(second.hasStarted()).toBe(false);

    writeFileSync(join(root, "finish"), "");
    const [code] = await once(second.run, "close");
    expect(code, second.said()).toBe(0);
    expect(second.hasStarted()).toBe(true);
  });

  it("ends a waiting run that has no time left for its tests", async () => {
    const first = start("first");
    await first.started();

    const deadline = { VERIFY_DEADLINE_MS: String(Date.now() + 60_000) };
    const second = startWith(deadline, "second");
    const [code] = await once(second.run, "close");

    expect(second.said()).toContain("no test ran and none failed");
    expect(code).toBe(1);
    expect(second.hasStarted()).toBe(false);
  });

  it("starts the waiting run once the first is aborted", async () => {
    const first = start("first");
    await first.started();
    const second = start("second");
    await second.waiting();

    first.run.kill("SIGKILL");

    await second.started();
  });

  it("runs a test file given by name beside a full run", async () => {
    const full = start("full");
    await full.started();

    const named = start("named", "quick.test.js");
    const [code] = await once(named.run, "close");

    expect(code, named.said()).toBe(0);
    expect(named.said()).not.toContain(WAITING);
    expect(full.run.exitCode).toBeNull();
  });
});
