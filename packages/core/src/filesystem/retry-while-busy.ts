import { setTimeout as pause } from "node:timers/promises";
import { isBusy } from "./errno";

export async function retryWhileBusy<T>(
  work: () => Promise<T>,
  { retryForMs, pauseMs }: { retryForMs: number; pauseMs: number },
): Promise<T> {
  const giveUpAt = performance.now() + retryForMs;
  while (true) {
    try {
      return await work();
    } catch (error) {
      if (!isBusy(error) || performance.now() >= giveUpAt) {
        throw error;
      }
    }
    await pause(pauseMs);
  }
}
