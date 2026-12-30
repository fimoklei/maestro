import { spawn } from "node:child_process";
import { once } from "node:events";
import { createServer } from "node:net";
import { afterEach, describe, expect, it } from "vitest";
import { takeTestSlot } from "../../scripts/lib/test-slots.mjs";

const host = "127.0.0.1";
const cleanups: (() => unknown)[] = [];

afterEach(async () => {
  for (const cleanup of cleanups.splice(0)) await cleanup();
});

async function freeSlot() {
  const server = createServer().listen(0, host);
  await once(server, "listening");
  const address = server.address();
  if (address === null || typeof address === "string") {
    throw new Error("the probe server has no port");
  }
  server.close();
  await once(server, "close");
  return { host, port: address.port };
}

function take(
  slots: { host: string; port: number }[],
  options: { limitMs?: number; givesUp?: boolean } = {},
) {
  let said: (line: string) => void = () => {};
  const waiting = new Promise<string>((resolve) => {
    said = resolve;
  });
  const taken = takeTestSlot({
    slots,
    say: said,
    retryMs: 10,
    limitMs: options.limitMs ?? 60_000,
    givesUp: options.givesUp ?? false,
  });
  cleanups.push(async () => (await taken)?.());
  return { taken, waiting };
}

describe("the test queue", () => {
  it("holds a run until the one before it is done", async () => {
    const slot = await freeSlot();
    const release = await take([slot]).taken;
    const second = take([slot]);

    expect(await second.waiting).toContain("Waiting for a test slot");
    await release?.();

    await expect(second.taken).resolves.toBeTypeOf("function");
  });

  it("starts a second run in the second slot and holds the third", async () => {
    const slots = [await freeSlot(), await freeSlot()];
    const release = await take(slots).taken;
    await take(slots).taken;
    const third = take(slots);

    expect(await third.waiting).toContain("Waiting for a test slot");
    await release?.();

    await expect(third.taken).resolves.toBeTypeOf("function");
  });

  it("frees the slot of a run that was killed", async () => {
    const slot = await freeSlot();
    const holder = spawn(process.execPath, [
      "-e",
      `require("node:net").createServer().listen(${slot.port}, "${host}", () => console.log("held"))`,
    ]);
    cleanups.push(() => holder.kill("SIGKILL"));
    await once(holder.stdout, "data");
    const next = take([slot]);
    await next.waiting;

    holder.kill("SIGKILL");

    await expect(next.taken).resolves.toBeTypeOf("function");
  });

  it("starts anyway once the wait passes its limit", async () => {
    const slot = await freeSlot();
    await take([slot]).taken;

    await expect(take([slot], { limitMs: 30 }).taken).resolves.toBeTypeOf(
      "function",
    );
  });

  it("starts without a slot when the computer refuses to hand one out", async () => {
    const elsewhere = { host: "203.0.113.1", port: 24_100 };

    await expect(take([elsewhere]).taken).resolves.toBeTypeOf("function");
  });
});
