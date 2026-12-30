import { rename } from "node:fs/promises";
import { inComparableCase } from "../filesystem/letter-case";
import { retryWhileBusy } from "../filesystem/retry-while-busy";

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
  await inTurn(inComparableCase(to, platform), () =>
    retryWhileBusy(() => rename(from, to), {
      retryForMs: RETRY_FOR_MS,
      pauseMs: RETRY_PAUSE_MS,
    }),
  );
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
