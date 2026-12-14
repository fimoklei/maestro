export interface QuotaCheck {
  ok: boolean;
  /** Null when GitHub did not answer. */
  remaining: number | null;
  /** UTC time the quota refills, `HH:MM:SSZ`; null when GitHub did not answer. */
  resetAt: string | null;
  resetMs: number | null;
}

export function checkQuota(
  needed: number,
  get?: (url: string) => Promise<{ ok: boolean; json: () => Promise<unknown> }>,
): Promise<QuotaCheck>;

export function waitForReset(
  quota: Pick<QuotaCheck, "ok" | "resetMs">,
  now: number,
): number | null;
