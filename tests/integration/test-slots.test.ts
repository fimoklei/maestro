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

async function freeSlots(count: number) {
  const servers = await Promise.all(
    Array.from({ length: count }, async () => {
      const server = createServer().listen(0, host);
      await once(server, "listening");
      return server;
    }),
  );
  return Promise.all(
    servers.map(async (server) => {
      const address = server.address();
      if (address === null || typeof address === "string") {
        throw new Error("the probe server has no port");
      }
      server.close();
      await once(server, "close");
      return { host, port: address.port };
    }),
  );
}

function take(
  slots: { host: string; port: number }[],
  options: { roomForAnother?: boolean; limitMs?: number } = {},
) {
  let said: (line: string) => void = () => {};
  const waiting = new Promise<string>((resolve) => {
    said = resolve;
  });
  const taken = takeTestSlot({
    slots,
    roomForAnother: () => options.roomForAnother ?? true,
    say: said,
    retryMs: 10,
    limitMs: options.limitMs ?? 60_000,
  });
  cleanups.push(async () => (await taken)());
  return { taken, waiting };
}

describe("the test queue", () => {
  it("holds a run until the one before it is done", async () => {
    const slots = await freeSlots(1);
    const release = await take(slots).taken;
    const second = take(slots);

    expect(await second.waiting).toContain("Waiting for a test slot");
    await release();

    await expect(second.taken).resolves.toBeTypeOf("function");
  });

  it("starts a second run beside the first while memory allows", async () => {
    const slots = await freeSlots(2);
    await take(slots).taken;

    await expect(take(slots).taken).resolves.toBeTypeOf("function");
  });

  it("holds a second run while memory is short", async () => {
    const slots = await freeSlots(2);
    const release = await take(slots).taken;
    const second = take(slots, { roomForAnother: false });

    expect(await second.waiting).toContain("Waiting for a test slot");
    await release();
    await second.taken;
  });

  it("starts a lone run even while memory is short", async () => {
    const slots = await freeSlots(2);

    await expect(
      take(slots, { roomForAnother: false }).taken,
    ).resolves.toBeTypeOf("function");
  });

  it("frees the slot of a run that was killed", async () => {
    const [slot] = await freeSlots(1);
    if (slot === undefined) throw new Error("no slot");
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
    const slots = await freeSlots(1);
    await take(slots).taken;

    await expect(take(slots, { limitMs: 30 }).taken).resolves.toBeTypeOf(
      "function",
    );
  });

  it("starts without a slot when the computer refuses to hand one out", async () => {
    const elsewhere = [{ host: "203.0.113.1", port: 24_100 }];

    await expect(take(elsewhere).taken).resolves.toBeTypeOf("function");
  });
});
