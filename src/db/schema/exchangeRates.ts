import { sql } from "drizzle-orm";
import { check, index, integer, primaryKey, sqliteTable, text } from "drizzle-orm/sqlite-core";

export type RateSource = "frankfurter" | "exchangerate-api" | "manual";

/**
 * Cached exchange rates for foreign-currency recurrences (docs/features/recurrences.md).
 * `rate_scaled` = home units per 1 foreign unit × 10⁸, as an integer — never a float.
 * `rate_date` is the date the rate is for; `published_on` is the provider's date
 * (weekends/holidays resolve to the previous business day).
 */
export const exchangeRates = sqliteTable(
  "exchange_rates",
  {
    currency: text("currency").notNull(),
    homeCurrency: text("home_currency").notNull(),
    rateDate: text("rate_date").notNull(),
    rateScaled: integer("rate_scaled").notNull(),
    source: text("source").$type<RateSource>().notNull(),
    publishedOn: text("published_on"),
    fetchedAt: integer("fetched_at").notNull(),
  },
  (table) => [
    primaryKey({ columns: [table.currency, table.homeCurrency, table.rateDate] }),
    check("exchange_rates_positive", sql`rate_scaled > 0`),
    check("exchange_rates_source", sql`source IN ('frankfurter', 'exchangerate-api', 'manual')`),
    index("exchange_rates_lookup_idx").on(sql`currency`, sql`home_currency`, sql`rate_date`),
  ],
);
