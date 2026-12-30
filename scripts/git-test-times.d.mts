export type Seconds = Record<string, number>;
export function secondsInLog(log: string): Seconds;
export function updatedTimes(given: {
  recorded: Seconds;
  measured: Seconds;
  files: string[];
}): Seconds;
