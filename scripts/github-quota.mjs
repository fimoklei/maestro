// A default apm install probes github.com anonymously before it uses a token,
// so it spends the IP address's unauthenticated GitHub quota (60 per hour).
// `node scripts/github-quota.mjs <needed>` exits 1 when fewer remain.
import { pathToFileURL } from "node:url";

/** Quota left for anonymous calls; never throws, unknown counts as short. */
export async function checkQuota(needed, get = fetch) {
  try {
    const response = await get("https://api.github.com/rate_limit");
    if (!response.ok)
      return { ok: false, remaining: null, resetAt: null, resetMs: null };
    const { remaining, reset } = (await response.json()).resources.core;
    return {
      ok: remaining >= needed,
      remaining,
      resetAt: `${new Date(reset * 1000).toISOString().slice(11, 19)}Z`,
      resetMs: reset * 1000,
    };
  } catch {
    return { ok: false, remaining: null, resetAt: null, resetMs: null };
  }
}

const AFTER_RESET_MS = 30_000;
const LONGEST_WAIT_MS = 3_600_000 + AFTER_RESET_MS;

export function waitForReset(quota, now) {
  if (quota.ok) return 0;
  if (quota.resetMs === null) return null;
  const wait = Math.max(quota.resetMs - now + AFTER_RESET_MS, AFTER_RESET_MS);
  return wait > LONGEST_WAIT_MS ? null : wait;
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const needed = Number(process.argv[2] ?? 1);
  const { ok, remaining, resetAt } = await checkQuota(needed);
  console.log(
    `anonymous GitHub quota: ${remaining ?? "unknown"} left (need ${needed}), resets ${resetAt ?? "unknown"}`,
  );
  process.exit(ok ? 0 : 1);
}
