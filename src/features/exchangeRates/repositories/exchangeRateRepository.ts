import { and, asc, desc, eq, gt, lte } from "drizzle-orm";

import type { DbExecutor } from "@/db/client";
import { exchangeRates } from "@/db/schema";

export type ExchangeRateRow = typeof exchangeRates.$inferSelect;

export function upsertRate(ex: DbExecutor, row: ExchangeRateRow): void {
  ex.insert(exchangeRates)
    .values(row)
    .onConflictDoUpdate({
      target: [exchangeRates.currency, exchangeRates.homeCurrency, exchangeRates.rateDate],
      set: { rateScaled: row.rateScaled, source: row.source, publishedOn: row.publishedOn, fetchedAt: row.fetchedAt },
    })
    .run();
}

const pair = (currency: string, home: string) =>
  and(eq(exchangeRates.currency, currency), eq(exchangeRates.homeCurrency, home));

export function findExactRate(ex: DbExecutor, currency: string, home: string, date: string): ExchangeRateRow | undefined {
  return ex.select().from(exchangeRates).where(and(pair(currency, home), eq(exchangeRates.rateDate, date))).get();
}

/** Newest rate on or before `date`, else the oldest after it (used when offline). */
export function findNearestRate(ex: DbExecutor, currency: string, home: string, date: string): ExchangeRateRow | undefined {
  return (
    ex
      .select()
      .from(exchangeRates)
      .where(and(pair(currency, home), lte(exchangeRates.rateDate, date)))
      .orderBy(desc(exchangeRates.rateDate))
      .get() ??
    ex
      .select()
      .from(exchangeRates)
      .where(and(pair(currency, home), gt(exchangeRates.rateDate, date)))
      .orderBy(asc(exchangeRates.rateDate))
      .get()
  );
}

export function findLatestRate(ex: DbExecutor, currency: string, home: string): ExchangeRateRow | undefined {
  return ex.select().from(exchangeRates).where(pair(currency, home)).orderBy(desc(exchangeRates.rateDate)).get();
}
