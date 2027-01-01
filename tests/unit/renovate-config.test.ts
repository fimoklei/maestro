import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { readApmRange } from "../../scripts/apm-range.mjs";

type Rule = Record<string, unknown> & {
  matchManagers?: string[];
  matchDepNames?: string[];
  matchPackageNames?: string[];
  prBodyNotes?: string[];
  addLabels?: string[];
  groupName?: string | null;
};

const config = JSON.parse(readFileSync("renovate.json", "utf8")) as Rule & {
  packageRules: Rule[];
  customManagers: {
    managerFilePatterns: string[];
    matchStrings: string[];
    depNameTemplate: string;
  }[];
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

  it("rebases a pull request only on a conflict, except the apm bump", () => {
    expect(config.rebaseWhen).toBe("conflicted");
    expect(config.lockFileMaintenance.rebaseWhen).toBeUndefined();
    expect(config.vulnerabilityAlerts.rebaseWhen).toBeUndefined();
    const overriding = config.packageRules.filter(
      (rule) => rule.rebaseWhen !== undefined,
    );
    expect(overriding).toEqual([apmRule]);
  });

  it("tells every pull request a human merges, and not the apm bump, to update the branch first", () => {
    const update = /behind `main`, press \*\*Update branch\*\*/;
    const telling = config.packageRules.filter((rule) =>
      notes(rule).some((note) => update.test(note)),
    );
    expect(telling).toEqual([
      expect.objectContaining({ matchManagers: ["!custom.regex"] }),
    ]);
  });

  it("raises the newest supported apm in the range file and the readme, in one bump", () => {
    const { ceiling } = readApmRange(".");
    const read = config.customManagers.map((manager) => {
      const [file = ""] = ["apm-range.json", "README.md"].filter((path) =>
        manager.managerFilePatterns.some((pattern) =>
          new RegExp(pattern.slice(1, -1)).test(path),
        ),
      );
      const [found] = manager.matchStrings.flatMap((each) => [
        ...readFileSync(file, "utf8").matchAll(new RegExp(each, "g")),
      ]);
      return [manager.depNameTemplate, file, found?.groups?.currentValue];
    });
    expect(read).toEqual([
      ["apm-cli", "apm-range.json", ceiling],
      ["apm-cli", "README.md", ceiling],
    ]);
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

  it("labels every pull request that asks for a browser check, so the browser-check check fails until the label goes", () => {
    const asking = [config.lockFileMaintenance, ...config.packageRules].filter(
      (rule) =>
        notes(rule).some((note) => /Browser verification required/.test(note)),
    );
    expect(asking).toContain(config.lockFileMaintenance);
    expect(asking.length).toBeGreaterThan(1);
    for (const rule of asking)
      expect(rule.addLabels).toContain("needs-browser-check");
  });

  it("gives Biome its own pull request, apart from the dev tooling group", () => {
    const biome = config.packageRules.filter((rule) =>
      rule.matchPackageNames?.includes("@biomejs/biome"),
    );
    expect(biome).toEqual([expect.objectContaining({ groupName: "biome" })]);
    const devTooling = config.packageRules.findIndex(
      (rule) => rule.groupName === "dev tooling",
    );
    expect(config.packageRules.indexOf(biome[0] as Rule)).toBeGreaterThan(
      devTooling,
    );
  });
});
