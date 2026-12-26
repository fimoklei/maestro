import { createServer } from "node:net";
import { freemem, totalmem } from "node:os";
import { basename } from "node:path/win32";
import { setTimeout as sleep } from "node:timers/promises";

const GB = 1024 ** 3;
const MEMORY_PER_RUN = 8 * GB;
const FREE_MEMORY_FOR_ANOTHER = 4 * GB;
const HOST = "127.0.0.1";
const FIRST_PORT = 24_100;
const RETRY_MS = 1_000;
const LIMIT_MS = 10 * 60_000;
const SAY_EVERY_MS = 30_000;
const HELD = "MAESTRO_TEST_SLOT";

export const testSlotCount = (totalBytes) =>
  Math.max(1, Math.round(totalBytes / MEMORY_PER_RUN));

export function needsTestSlot({ env, argv, interactive }) {
  if (env.CI || env[HELD]) return false;
  if (basename(argv[1] ?? "") !== "vitest.mjs") return false;
  return !interactive || argv.includes("run") || argv.includes("--run");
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

async function tryTake(slots, roomForAnother) {
  const results = await Promise.allSettled(slots.map(open));
  const opened = results.flatMap(({ value }) => (value ? [value] : []));
  const refused = results.find(({ status }) => status === "rejected");
  const alone = opened.length === slots.length;
  const mayStart = !refused && (alone || roomForAnother());
  const kept = mayStart ? opened.shift() : undefined;
  await Promise.all(opened.map(close));
  if (refused) throw refused.reason;
  return kept;
}

export async function takeTestSlot({
  slots,
  roomForAnother,
  say,
  retryMs,
  limitMs,
}) {
  const startedAt = Date.now();
  let saidAt = Number.NEGATIVE_INFINITY;
  while (true) {
    let server;
    try {
      server = await tryTake(slots, roomForAnother);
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

export const currentSlotCount = () => testSlotCount(totalmem());

const roomForAnother = () =>
  process.platform === "darwin" || freemem() >= FREE_MEMORY_FOR_ANOTHER;

export async function holdTestSlot() {
  const interactive = Boolean(process.stdin.isTTY);
  if (!needsTestSlot({ env: process.env, argv: process.argv, interactive })) {
    return;
  }
  await takeTestSlot({
    slots: Array.from({ length: currentSlotCount() }, (_, index) => ({
      host: HOST,
      port: FIRST_PORT + index,
    })),
    roomForAnother,
    say: (line) => process.stderr.write(`[test queue] ${line}\n`),
    retryMs: RETRY_MS,
    limitMs: LIMIT_MS,
  });
  process.env[HELD] = "1";
}
