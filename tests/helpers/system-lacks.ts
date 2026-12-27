import type { TestContext } from "vitest";

const LACKED_BY = {
  "executable bits": ["win32"],
  "named pipes": ["win32"],
  "unix sockets": ["win32"],
  "double quotes in a folder name": ["win32"],
  "a not-a-folder error": ["win32"],
  "the Windows process list": ["darwin", "linux"],
} satisfies Record<string, NodeJS.Platform[]>;

type SystemFeature = keyof typeof LACKED_BY;

const systemHas = (feature: SystemFeature): boolean =>
  !(LACKED_BY[feature] as NodeJS.Platform[]).includes(process.platform);

export const needs = (context: TestContext, feature: SystemFeature): void =>
  context.skip(!systemHas(feature), `${process.platform} lacks ${feature}`);
