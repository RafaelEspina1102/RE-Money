import { toScaledRate } from "@/shared/lib/currency";
import type { RateSource } from "@/db/schema";

/**
 * The only network code in RE-Money (owner decision 2026-11-15): daily exchange
 * rates for foreign-currency recurrences. Requests carry only currency codes and
 * a date. Never call this inside a database transaction.
 */

export interface FetchedRate {
  rateScaled: number;
  source: RateSource;
  publishedOn: string | null;
}

const TIMEOUT_MS = 10_000;

async function getJson(url: string): Promise<unknown> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    const response = await fetch(url, { signal: controller.signal, headers: { Accept: "application/json" } });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    return await response.json();
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Frankfurter (primary): one currency per request with the foreign currency as
 * base, which returns full precision. Supports past dates.
 */
async function fromFrankfurter(currency: string, home: string, date: string): Promise<FetchedRate | null> {
  const url = `https://api.frankfurter.dev/v2/rates?base=${encodeURIComponent(currency)}&quotes=${encodeURIComponent(home)}&date=${date}`;
  const body = await getJson(url);
  const row = Array.isArray(body) ? (body[0] as { rate?: unknown; date?: unknown } | undefined) : undefined;
  const rateScaled = typeof row?.rate === "number" || typeof row?.rate === "string" ? toScaledRate(row.rate) : null;
  if (rateScaled === null) return null;
  return { rateScaled, source: "frankfurter", publishedOn: typeof row?.date === "string" ? row.date : null };
}

/** ExchangeRate-API open endpoint (fallback, today's rate only). Requires visible attribution. */
async function fromExchangeRateApi(currency: string, home: string): Promise<FetchedRate | null> {
  const body = (await getJson(`https://open.er-api.com/v6/latest/${encodeURIComponent(currency)}`)) as {
    result?: string;
    rates?: Record<string, unknown>;
    time_last_update_unix?: number;
  };
  const rate = body?.result === "success" ? body.rates?.[home] : undefined;
  const rateScaled = typeof rate === "number" ? toScaledRate(rate) : null;
  if (rateScaled === null) return null;
  const published = typeof body.time_last_update_unix === "number" ? new Date(body.time_last_update_unix * 1000).toISOString().slice(0, 10) : null;
  return { rateScaled, source: "exchangerate-api", publishedOn: published };
}

/** Rate for `date`; falls back to the latest rate from the second provider only when `date` is today. */
export async function fetchRate(currency: string, home: string, date: string, isToday: boolean): Promise<FetchedRate | null> {
  try {
    const rate = await fromFrankfurter(currency, home, date);
    if (rate) return rate;
  } catch {
    // fall through to the backup provider
  }
  if (!isToday) return null;
  try {
    return await fromExchangeRateApi(currency, home);
  } catch {
    return null;
  }
}
