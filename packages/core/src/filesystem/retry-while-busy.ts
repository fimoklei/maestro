import { setTimeout as pause } from "node:timers/promises";
import { isBusy } from "./errno";

export async function retryWhileBusy<T>(
  work: () => Promise<T>,
  { retries, pauseMs }: { retries: number; pauseMs: number },
): Promise<T> {
  for (let retry = 0; ; retry++) {
    try {
      return await work();
    } catch (error) {
      if (!isBusy(error) || retry === retries) {
        throw error;
      }
    }
    await pause(pauseMs);
  }
}
