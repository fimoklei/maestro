import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

type Rule = Record<string, unknown> & {
  matchManagers?: string[];
  matchDepNames?: string[];
  prBodyNotes?: string[];
};

const config = JSON.parse(readFileSync("renovate.json", "utf8")) as Rule & {
  packageRules: Rule[];
  lockFileMaintenance: Rule;
  vulnerabilityAlerts: Rule;
};
const isApmRule = (rule: Rule) =>
  rule.matchManagers?.includes("custom.regex") === true &&
  rule.matchDepNames?.includes("apm-cli") === true;
const apmRule = config.packageRules.find(isApmRule);
const notes = (rule: Rule) => rule.prBodyNotes ?? [];

describe("the Renovate config", () => {
  it("keeps automerge off for every dependency but the apm bump", () => {
    expect(config.automerge).toBe(false);
    expect(config.lockFileMaintenance.automerge).toBeUndefined();
    expect(config.vulnerabilityAlerts.automerge).toBeUndefined();
    const automerging = config.packageRules.filter(
      (rule) => rule.automerge !== undefined,
    );
    expect(automerging).toEqual([apmRule]);
  });

  it("automerges the apm bump only through Renovate, squashed, onto the newest main", () => {
    expect(apmRule).toMatchObject({
      automerge: true,
      platformAutomerge: false,
      automergeStrategy: "squash",
      rebaseWhen: "behind-base-branch",
    });
  });

  it("tells the apm bump that Renovate merges it, and every other pull request that auto-merge is off", () => {
    const off = /Auto-merge is off/;
    expect(notes(config).some((note) => off.test(note))).toBe(false);
    expect(notes(apmRule ?? {}).some((note) => off.test(note))).toBe(false);
    const offRules = config.packageRules.filter((rule) =>
      notes(rule).some((note) => off.test(note)),
    );
    expect(offRules).toEqual([
      expect.objectContaining({ matchManagers: ["!custom.regex"] }),
    ]);
    expect(notes(apmRule ?? {}).join(" ")).toMatch(
      /Renovate squash-merges this pull request itself/,
    );
  });
});
