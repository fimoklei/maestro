import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const fixture = (name: string): string =>
  readFileSync(join(import.meta.dirname, "../fixtures", name), "utf8");

const DEPLOYED_PATH = /\.(claude|agents)\/skills\//;

describe("apm behaviour Maestro relies on without parsing it", () => {
  it("previews an uninstall without the deployed files the real run deletes", () => {
    expect(fixture("apm-uninstall-ok.txt")).toMatch(DEPLOYED_PATH);
    expect(fixture("apm-uninstall-dry-run.txt")).not.toMatch(DEPLOYED_PATH);
  });

  it("leaves an exact tag pin where it is on apm update", () => {
    const output = fixture("apm-update-noop.txt");

    expect(output.match(/\bv\d+\.\d+\.\d+\b/g) ?? []).toEqual([]);
    expect(output).not.toMatch(
      /installed \d+ apm dependenc|updated apm\.lock\.yaml/i,
    );
  });

  it("lists targets from the project folder alone, so a repo holding only .claude/ shows claude alone active", () => {
    const rows = JSON.parse(fixture("apm-targets-claude.json")) as {
      target: string;
      status: string;
      source: string | null;
      deploy_dir: string;
    }[];

    expect(
      rows
        .filter((row) => row.status === "active")
        .map((row) => [row.target, row.source]),
    ).toEqual([["claude", ".claude/"]]);
    expect(rows.map((row) => row.deploy_dir)).not.toContainEqual(
      expect.stringMatching(/^[~/]/),
    );
  });
});
