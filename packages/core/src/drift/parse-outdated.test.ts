import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { parseOutdated } from "./parse-outdated";

function fixture(name: string): string {
  return readFileSync(
    join(import.meta.dirname, "../../../../tests/fixtures", name),
    "utf8",
  );
}

describe("parseOutdated", () => {
  it("returns the deployed -> latest version pair per behind skill", () => {
    expect(parseOutdated(fixture("apm-outdated-global.txt"))).toEqual({
      ok: true,
      behind: [{ name: "tdd", current: "v0.5.0", latest: "v0.6.0" }],
    });
  });

  it("recognises 'all dependencies are up-to-date' as an empty behind set", () => {
    expect(parseOutdated("\n[*] All dependencies are up-to-date\n")).toEqual({
      ok: true,
      behind: [],
    });
  });

  it("recognises 'no remote dependencies to check' as an empty behind set", () => {
    expect(parseOutdated("\n[*] No remote dependencies to check\n")).toEqual({
      ok: true,
      behind: [],
    });
  });

  it("recovers the pair from a narrow-width row whose name still fits", () => {
    const narrow =
      "| fimoklei/agent-harness/skills/tdd | v0.5.0 | v0.5.1 | outdated | git tags |";
    expect(parseOutdated(narrow)).toEqual({
      ok: true,
      behind: [{ name: "tdd", current: "v0.5.0", latest: "v0.5.1" }],
    });
  });

  it("ignores rows whose status is not outdated", () => {
    const mixed = [
      "| owner/repo/skills/tdd      | v1.0.0 | v1.1.0 | outdated  | git tags |",
      "| owner/repo/skills/diagnose | v2.0.0 | v2.0.0 | up-to-date| git tags |",
    ].join("\n");
    expect(parseOutdated(mixed)).toEqual({
      ok: true,
      behind: [{ name: "tdd", current: "v1.0.0", latest: "v1.1.0" }],
    });
  });

  it("fails when apm reports outdated deps but no row parses", () => {
    const driftedFormat = [
      "| owner/repo/skills/tdd | v1.0.0 | v1.1.0 | outdated | git tags | extra |",
      "[!] 1 outdated dependency found",
    ].join("\n");
    expect(parseOutdated(driftedFormat)).toEqual({ ok: false });
  });

  it("fails on unrecognised output that is neither a known empty state nor a table", () => {
    expect(parseOutdated("apm: command not found\n")).toEqual({ ok: false });
  });

  it("reports a dep apm could not check as unverified, never up-to-date", () => {
    const couldNotCheck = [
      "                                          Dependency Status",
      "| fimoklei/agent-harness/skills/tdd | v0.5.1 | - | unknown | |",
      "[i] Some dependencies could not be checked (branch/commit refs)",
    ].join("\n");
    expect(parseOutdated(couldNotCheck)).toEqual({
      ok: false,
      reason: "unverified",
    });
  });

  it("reports apm's captured could-not-check table as unverified", () => {
    expect(parseOutdated(fixture("apm-outdated-could-not-check.txt"))).toEqual({
      ok: false,
      reason: "unverified",
    });
  });

  it("reads 'unknown' outside the Status column as ordinary data, not uncheckable", () => {
    const unknownVersion =
      "| owner/repo/skills/tdd | unknown | v0.5.1 | outdated | git tags |";
    expect(parseOutdated(unknownVersion)).toEqual({
      ok: true,
      behind: [{ name: "tdd", current: "unknown", latest: "v0.5.1" }],
    });
  });

  it("finds the Status column on an uncheckable row despite its empty Source cell", () => {
    const rowOnly = "| owner/repo/skills/tdd | v0.5.0 | - | unknown | |";
    expect(parseOutdated(rowOnly)).toEqual({ ok: false, reason: "unverified" });
  });

  it("never lets an uncheckable dep hide behind a checkable outdated one", () => {
    const mixed = [
      "| owner/repo/skills/tdd | v0.5.0 | v0.5.1 | outdated | git tags |",
      "| owner/repo/skills/foo | v1.0.0 | - | unknown | |",
      "[i] Some dependencies could not be checked (branch/commit refs)",
    ].join("\n");
    expect(parseOutdated(mixed)).toEqual({ ok: false, reason: "unverified" });
  });

  describe("shape of the fields it forwards to the browser", () => {
    const row = (name: string, current: string, latest: string) =>
      `| ${name} | ${current} | ${latest} | outdated | git tags |`;

    it("refuses a package cell whose last segment is not a skill slug", () => {
      expect(
        parseOutdated(row("owner/repo/skills/Not A Slug", "v0.5.0", "v0.5.1")),
      ).toEqual({ ok: false });
    });

    it("refuses a version cell carrying a path", () => {
      expect(
        parseOutdated(
          row(
            "owner/repo/skills/tdd",
            "v0.5.0",
            "/Users/someone/.codex/skills/secret-scan",
          ),
        ),
      ).toEqual({ ok: false });
    });

    it("refuses a version cell carrying a credential-bearing URL", () => {
      expect(
        parseOutdated(
          row(
            "owner/repo/skills/tdd",
            "https://x-access-token:ghp_secret@github.com/o/r.git",
            "v0.5.1",
          ),
        ),
      ).toEqual({ ok: false });
    });

    it("refuses a version cell carrying a bare token", () => {
      expect(
        parseOutdated(
          row("owner/repo/skills/tdd", "v0.5.0", "ghp_secret_0123456789"),
        ),
      ).toEqual({ ok: false });
    });

    it("accepts the prerelease tags a real harness publishes", () => {
      expect(
        parseOutdated(row("owner/repo/skills/tdd", "v1.2.3-rc.1", "v1.2.4")),
      ).toEqual({
        ok: true,
        behind: [{ name: "tdd", current: "v1.2.3-rc.1", latest: "v1.2.4" }],
      });
    });
  });
});
