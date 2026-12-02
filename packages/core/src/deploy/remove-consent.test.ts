import { describe, expect, it } from "vitest";
import type { DeployTarget } from "./deploy-skill";
import type { RemoveCheck } from "./remove-check";
import { RemoveConsentIssuer } from "./remove-consent";

const GLOBAL: DeployTarget = { kind: "global" };
const REPO: DeployTarget = { kind: "repo", repoPath: "/repo" };

function issuer() {
  return new RemoveConsentIssuer();
}

describe("RemoveConsentIssuer receipts", () => {
  const scope = { target: GLOBAL, name: "tdd" };

  const CLEAN = {
    scope: "global",
    tools: [
      {
        tool: "claude",
        path: "~/.claude/skills",
        detected: true,
        warning: null,
      },
      {
        tool: "codex",
        path: "~/.agents/skills",
        detected: true,
        warning: null,
      },
    ],
  } as const satisfies RemoveCheck;
  const UNVERIFIABLE = {
    scope: "global",
    tools: [
      {
        tool: "claude",
        path: "~/.claude/skills",
        detected: true,
        warning: "cannot-verify-local-edits",
      },
      {
        tool: "codex",
        path: "~/.agents/skills",
        detected: true,
        warning: null,
      },
    ],
  } as const satisfies RemoveCheck;

  it("accepts back the receipt it minted for the same skill, target and cost", () => {
    const consent = issuer();

    expect(
      consent.accepts(scope, CLEAN, null, consent.receipt(scope, CLEAN, null)),
    ).toBe(true);
  });

  it("refuses a request that carries no receipt at all", () => {
    expect(issuer().accepts(scope, CLEAN, null, undefined)).toBe(false);
  });

  it("refuses a receipt a caller merely guessed", () => {
    expect(issuer().accepts(scope, CLEAN, null, "a".repeat(64))).toBe(false);
  });

  it("refuses a receipt that is not even token-shaped", () => {
    expect(issuer().accepts(scope, CLEAN, null, "not-hex")).toBe(false);
  });

  it("refuses a token-shaped prefix of the receipt it minted", () => {
    const consent = issuer();

    expect(
      consent.accepts(
        scope,
        CLEAN,
        null,
        consent.receipt(scope, CLEAN, null).slice(0, 8),
      ),
    ).toBe(false);
  });

  it("refuses a receipt minted for a different skill", () => {
    const consent = issuer();

    expect(
      consent.accepts(
        scope,
        CLEAN,
        null,
        consent.receipt({ ...scope, name: "jobs" }, CLEAN, null),
      ),
    ).toBe(false);
  });

  it("refuses a receipt minted for a different target", () => {
    const consent = issuer();

    expect(
      consent.accepts(
        scope,
        CLEAN,
        null,
        consent.receipt({ ...scope, target: REPO }, CLEAN, null),
      ),
    ).toBe(false);
  });

  it("refuses a receipt minted for a cost the copy no longer carries", () => {
    const consent = issuer();

    expect(
      consent.accepts(
        scope,
        UNVERIFIABLE,
        null,
        consent.receipt(scope, CLEAN, null),
      ),
    ).toBe(false);
  });

  it("accepts a receipt whose tools answered in a different order", () => {
    const consent = issuer();
    const reordered: RemoveCheck = {
      scope: "global",
      tools: [...CLEAN.tools].reverse(),
    };

    expect(
      consent.accepts(
        scope,
        reordered,
        null,
        consent.receipt(scope, CLEAN, null),
      ),
    ).toBe(true);
  });

  it("refuses a receipt minted before a removal reached an undetected tool's folder", () => {
    const consent = issuer();
    const reachesUndetected: RemoveCheck = {
      scope: "global",
      tools: CLEAN.tools.map((row) =>
        row.tool === "codex" ? { ...row, detected: false } : row,
      ),
    };

    expect(
      consent.accepts(
        scope,
        reachesUndetected,
        null,
        consent.receipt(scope, CLEAN, null),
      ),
    ).toBe(false);
  });

  it("refuses a receipt minted by another instance", () => {
    expect(
      issuer().accepts(
        scope,
        CLEAN,
        null,
        issuer().receipt(scope, CLEAN, null),
      ),
    ).toBe(false);
  });
});
