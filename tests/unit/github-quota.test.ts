import { describe, expect, it } from "vitest";
import { checkQuota, waitForReset } from "../../scripts/github-quota.mjs";

const RESET = Date.UTC(2026, 8, 30, 22, 6, 17) / 1000;

function answering(remaining: number) {
  return async () => ({
    ok: true,
    json: async () => ({ resources: { core: { remaining, reset: RESET } } }),
  });
}

describe("checkQuota", () => {
  it("passes when the anonymous quota covers the run", async () => {
    const result = await checkQuota(60, answering(60));

    expect(result).toEqual({
      ok: true,
      remaining: 60,
      resetAt: "22:06:17Z",
      resetMs: RESET * 1000,
    });
  });

  it("fails with the reset time when the quota falls short", async () => {
    const result = await checkQuota(60, answering(12));

    expect(result).toEqual({
      ok: false,
      remaining: 12,
      resetAt: "22:06:17Z",
      resetMs: RESET * 1000,
    });
  });

  it("fails closed when GitHub cannot answer", async () => {
    const result = await checkQuota(1, async () => {
      throw new Error("offline");
    });

    expect(result).toEqual({
      ok: false,
      remaining: null,
      resetAt: null,
      resetMs: null,
    });
  });
});

describe("waitForReset", () => {
  const short = { ok: false, remaining: 12, resetMs: RESET * 1000 };

  it("waits until just after the reset when the quota falls short", () => {
    expect(waitForReset(short, RESET * 1000 - 600_000)).toBe(630_000);
  });

  it("does not wait when the quota covers the run", () => {
    expect(waitForReset({ ...short, ok: true }, 0)).toBe(0);
  });

  it("gives up when GitHub named no reset", () => {
    expect(waitForReset({ ...short, resetMs: null }, 0)).toBeNull();
  });

  it("gives up when the reset lies more than an hour away", () => {
    expect(waitForReset(short, RESET * 1000 - 3_700_000)).toBeNull();
  });
});
