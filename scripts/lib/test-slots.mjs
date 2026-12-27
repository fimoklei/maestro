import { statSync } from "node:fs";
import { createServer } from "node:net";
import { basename } from "node:path/win32";
import { setTimeout as sleep } from "node:timers/promises";
import { parseCLI } from "vitest/node";

const HOST = "127.0.0.1";
const RETRY_MS = 1_000;
const SAY_EVERY_MS = 30_000;
const PASSED_THE_QUEUE = "MAESTRO_TEST_SLOT";

export const testQueue = (platform) => ({
  ports: platform === "darwin" ? [24_100, 24_101] : [24_100],
  limitMs: 30 * 60_000,
});

function namesOnlyFiles(args, isFile) {
  const { filter } = parseCLI(["vitest", ...args]);
  return (
    filter.length > 0 &&
    filter.every((name) => isFile(name.replace(/:\d+$/, "")))
  );
}

export function needsTestSlot({ env, argv, interactive, isFile }) {
  if (env.CI || env[PASSED_THE_QUEUE]) return false;
  if (basename(argv[1] ?? "") !== "vitest.mjs") return false;
  const watches =
    interactive && !argv.includes("run") && !argv.includes("--run");
  return !watches && !namesOnlyFiles(argv.slice(2), isFile);
}

const close = (server) => new Promise((done) => server.close(done));

const open = (slot) =>
  new Promise((done, refuse) => {
    const server = createServer((socket) => socket.destroy());
    server.unref();
    server.once("error", (error) =>
      error.code === "EADDRINUSE" ? done(null) : refuse(error),
    );
    server.listen({ ...slot, exclusive: true }, () => done(server));
  });

async function openFirstFree(slots) {
  for (const slot of slots) {
    const server = await open(slot);
    if (server) return server;
  }
  return null;
}

export async function takeTestSlot({ slots, say, retryMs, limitMs }) {
  const startedAt = Date.now();
  let saidAt = Number.NEGATIVE_INFINITY;
  while (true) {
    let server;
    try {
      server = await openFirstFree(slots);
    } catch (error) {
      say(`Starting without a test slot (${error.code}).`);
      return async () => {};
    }
    if (server) return () => close(server);

    const now = Date.now();
    if (now - startedAt >= limitMs) {
      say("Starting without a test slot: the wait passed its limit.");
      return async () => {};
    }
    if (now - saidAt >= SAY_EVERY_MS) {
      say("Waiting for a test slot: other test runs are using the memory.");
      saidAt = now;
    }
    await sleep(retryMs * (0.5 + Math.random()));
  }
}

const isFile = (path) =>
  statSync(path, { throwIfNoEntry: false })?.isFile() ?? false;

export async function holdTestSlot({ ports, limitMs }) {
  const interactive = Boolean(process.stdin.isTTY);
  const { env, argv } = process;
  if (needsTestSlot({ env, argv, interactive, isFile })) {
    await takeTestSlot({
      slots: ports.map((port) => ({ host: HOST, port })),
      say: (line) => process.stderr.write(`[test queue] ${line}\n`),
      retryMs: RETRY_MS,
      limitMs,
    });
  }
  env[PASSED_THE_QUEUE] = "1";
}
