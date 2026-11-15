import { db, type DbExecutor, runWrite } from "@/db/client";
import type { RateSource } from "@/db/schema";
import { todayLocalDate } from "@/shared/lib/dates";
import { validationError } from "@/shared/lib/errors";
import { findForeignCurrency, toScaledRate } from "@/shared/lib/currency";

import { readAllSettings, writeSetting } from "../../settings/repositories/settingsRepository";
import {
  type ExchangeRateRow,
  findExactRate,
  findLatestRate,
  findNearestRate,
  upsertRate,
} from "../repositories/exchangeRateRepository";
import { fetchRate } from "./rateClient";

const ONLINE_KEY = "exchange_rates_online";
const LAST_FETCH_KEY = "exchange_rates_last_fetch_at";
const DAY_MS = 86_400_000;

export interface ResolvedRate {
  rateScaled: number;
  /** Date of the rate actually used. */
  rateDate: string;
  source: RateSource;
  /** True when no rate for the exact date was available. */
  approximate: boolean;
}

export function homeCurrencyCode(ex: DbExecutor = db): string {
  return readAllSettings(ex).currency_code || "PHP";
}

/** Rate for an occurrence date: exact if cached, otherwise the nearest (approximate). Sync, DB only. */
export function resolveRate(ex: DbExecutor, currency: string, home: string, date: string): ResolvedRate | null {
  const row = findExactRate(ex, currency, home, date) ?? findNearestRate(ex, currency, home, date);
  if (!row) return null;
  return { rateScaled: row.rateScaled, rateDate: row.rateDate, source: row.source, approximate: row.rateDate !== date };
}

export interface RateNeed {
  currency: string;
  date: string;
}

export function isOnlineRatesEnabled(ex: DbExecutor = db): boolean {
  return readAllSettings(ex)[ONLINE_KEY] !== "false";
}

/**
 * Downloads missing rates for the given currency/date pairs. Network first, then
 * one short write. Never throws for network problems; returns how many were saved.
 */
export async function ensureRates(needs: RateNeed[]): Promise<number> {
  if (!isOnlineRatesEnabled() || needs.length === 0) return 0;
  const home = homeCurrencyCode();
  const today = todayLocalDate();
  const unique = [...new Map(needs.map((need) => [`${need.currency}|${need.date}`, need])).values()].filter(
    (need) => need.currency !== home && findForeignCurrency(need.currency) && need.date <= today && !findExactRate(db, need.currency, home, need.date),
  );
  const fetched: ExchangeRateRow[] = [];
  for (const need of unique.slice(0, 60)) {
    const rate = await fetchRate(need.currency, home, need.date, need.date === today);
    if (rate) {
      fetched.push({ currency: need.currency, homeCurrency: home, rateDate: need.date, ...rate, fetchedAt: Date.now() });
    }
  }
  if (fetched.length === 0) return 0;
  await runWrite((tx) => {
    for (const row of fetched) upsertRate(tx, row);
    writeSetting(tx, LAST_FETCH_KEY, String(Date.now()));
  });
  return fetched.length;
}

/** Today's rates for the given currencies, at most once a day unless `force`. */
export async function refreshDailyRates(currencies: string[], force = false): Promise<number> {
  const last = Number(readAllSettings(db)[LAST_FETCH_KEY] ?? 0);
  if (!force && Date.now() - last < DAY_MS) return 0;
  const today = todayLocalDate();
  return ensureRates(currencies.map((currency) => ({ currency, date: today })));
}

/** A rate typed by the user, stored for today. Unblocks held occurrences. */
export async function saveManualRate(currency: string, rateText: string): Promise<void> {
  const home = homeCurrencyCode();
  if (!findForeignCurrency(currency) || currency === home) throw validationError("Choose a foreign currency.");
  const rateScaled = toScaledRate(rateText);
  if (rateScaled === null) throw validationError(`Enter how many ${home} one ${currency} is worth, e.g. 63.72.`, "rate");
  return runWrite((tx) =>
    upsertRate(tx, {
      currency,
      homeCurrency: home,
      rateDate: todayLocalDate(),
      rateScaled,
      source: "manual",
      publishedOn: null,
      fetchedAt: Date.now(),
    }),
  );
}

export async function setOnlineRates(enabled: boolean): Promise<void> {
  return runWrite((tx) => writeSetting(tx, ONLINE_KEY, enabled ? "true" : "false"));
}

export interface CurrencyRateStatus {
  currency: string;
  latest: { rateScaled: number; rateDate: string; source: RateSource } | null;
}

export interface ExchangeRateStatus {
  online: boolean;
  lastFetchAt: number | null;
  home: string;
  currencies: CurrencyRateStatus[];
  usesExchangeRateApi: boolean;
}

export function getExchangeRateStatus(currencies: string[]): ExchangeRateStatus {
  const settings = readAllSettings(db);
  const home = homeCurrencyCode();
  const rows = currencies.map((currency) => {
    const row = findLatestRate(db, currency, home);
    return { currency, latest: row ? { rateScaled: row.rateScaled, rateDate: row.rateDate, source: row.source } : null };
  });
  const last = Number(settings[LAST_FETCH_KEY] ?? 0);
  return {
    online: settings[ONLINE_KEY] !== "false",
    lastFetchAt: last > 0 ? last : null,
    home,
    currencies: rows,
    usesExchangeRateApi: rows.some((row) => row.latest?.source === "exchangerate-api"),
  };
}

export function getLatestRate(currency: string): ResolvedRate | null {
  return resolveRate(db, currency, homeCurrencyCode(), todayLocalDate());
}
