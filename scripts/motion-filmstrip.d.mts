export type Reading = {
  target: string;
  name: string;
  duration: number;
  delay: number;
  iterations: number | "Infinity";
  easing: string;
  properties: string[];
};
export function parseArgs(argv: string[]): {
  url: string;
  steps: string[][];
  out: string;
  name: string;
  reduced: boolean;
  video: boolean;
};
export const captureScript: string;
export const readScript: string;
export function seekScript(fraction: number): string;
export function summaryLines(readings: Reading[]): string[];
