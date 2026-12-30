import { rename } from "node:fs/promises";
import { setTimeout as pause } from "node:timers/promises";
import { hasErrnoCode } from "../filesystem/errno";
import { inComparableCase } from "../filesystem/letter-case";

const BUSY_CODES = ["EPERM", "EACCES", "EBUSY"];
const RETRY_FOR_MS = 500;
const RETRY_PAUSE_MS = 15;

const lastReplacement = new Map<string, Promise<void>>();

export async function replaceFile(
  from: string,
  to: string,
  platform: NodeJS.Platform,
): Promise<void> {
  if (platform !== "win32") {
    await rename(from, to);
    return;
  }
  await inTurn(inComparableCase(to, platform), () => renameWhenFree(from, to));
}

async function inTurn(key: string, work: () => Promise<void>): Promise<void> {
  const before = lastReplacement.get(key) ?? Promise.resolve();
  const turn = before.then(work, work);
  lastReplacement.set(key, turn);
  try {
    await turn;
  } finally {
    if (lastReplacement.get(key) === turn) {
      lastReplacement.delete(key);
    }
  }
}

async function renameWhenFree(from: string, to: string): Promise<void> {
  const giveUpAt = performance.now() + RETRY_FOR_MS;
  while (performance.now() < giveUpAt) {
    try {
      await rename(from, to);
      return;
    } catch (error) {
      if (!BUSY_CODES.some((code) => hasErrnoCode(error, code))) {
        throw error;
      }
    }
    await pause(RETRY_PAUSE_MS);
  }
  await rename(from, to);
}
