# Recurrences

> Behaviour reference: MoneyWallet `recurrent_transactions` / `recurrent_transfers` tables,
> `RecurrenceSetting`, `RecurrenceHandlerIntentService`, `SQLDatabase.deleteRecurrentTransaction`.
> Added at the owner's request on 2026-11-15 (it was out of scope in architecture §2.3).

## How MoneyWallet does it

- A recurrent transaction/transfer is a template: amount, category, wallet(s), note, a start date, a rule
  (daily/weekly/monthly/yearly with an interval, ending forever / until a date / after N times), and
  `last_occurrence` / `next_occurrence`.
- A service creates every due occurrence as an **ordinary transaction**, catching up all missed dates
  up to today, then advances `next_occurrence`.
- Created transactions link back to the template and behave like any other record.
- Deleting the template clears that link; the transactions it created stay.

## How RE-Money does it

| Aspect | RE-Money behaviour | Same as MoneyWallet? |
|---|---|---|
| Where | Sidebar → **Recurrences**, with **Transactions** (income/expense) and **Transfer** tabs. | Yes (two lists). |
| Form | The same screen as the + button (account, category or From/To, note, calculator, date), plus a **required** "Repeats": **Daily**, **Weekly** (pick the weekday), **Monthly** (pick a day 1–31 or *End of month*) or **Yearly** (pick a month and a day, or end of month), each **every N** days/weeks/months/years (owner rules 2026-11-18). The date is **Starts on**: the first occurrence is the first matching day on or after it, at that time. Optional end date. | Yes (MoneyWallet: daily/weekly/monthly/yearly with an interval); no "after N times" end. |
| Monthly / yearly | On the chosen day; a day the month doesn't have (e.g. 31 in April, 29–31 in February) uses the month's last day. *End of month* always uses the last day. Time of day is kept. | Yes. |
| Creating occurrences | When the app opens and whenever it returns to the foreground, every due occurrence (date and time ≤ now) is created, catching up missed ones. Saving a recurrence whose first date is today or earlier creates those right away. No background jobs. | Yes, but triggered by app open instead of an alarm. |
| Created transactions | Ordinary income/expense/transfer: they count in Records, Analysis, Budget and balances, can be edited or deleted individually, and show a repeat icon. Deleting one does not re-create it. | Yes. |
| Editing a recurrence | Changes apply to future occurrences only. The schedule continues after the last occurrence already created, so nothing is created twice. Type can't change. | Yes. |
| Deleting a recurrence | Stops future occurrences; already-created transactions stay (link cleared). | Yes. |
| Archived account/category | The recurrence pauses and shows why; an account or category used by a recurrence is archived instead of deleted. | Stricter. |
| Backup / reset | Included in JSON and `.db` backups. *Reset records only* keeps recurrences (they are setup, like categories) and they continue from their next date; *Reset everything* erases them. | n/a |

## Data

- `recurrences` table: `type`, `amount_minor`, `account_id`, `to_account_id`, `category_id`, `note`,
  `frequency` (`daily`/`weekly`/`monthly`/`yearly`), `interval_count`, `weekday` (0 = Sun), `month_day`
  (1–31, −1 = end of month), `month` (1–12), `start_at`, `end_date`, `last_occurrence_at`
  (schedule state, not a cached total). CHECK constraints mirror the transaction link rules.
- `transactions.recurrence_id` → `recurrences.id` `ON DELETE SET NULL`.
- Each generated transaction has idempotency key `recurrence:<id>:<occurrence ms>`, so a repeated run
  can never insert the same occurrence twice.

## Code

`src/shared/lib/recurrence.ts` (date maths), `src/features/recurrences/**`,
`src/providers/RecurrenceRunner.tsx`, `src/app/(drawer)/recurrences.tsx`, `src/app/(modals)/recurrence.tsx`.
The entry screen is shared: `src/shared/components/EntryForm.tsx` (the + screen wraps it too).

## Foreign-currency recurrences (approved and built 2026-11-15)

For subscriptions billed in another currency (e.g. a USD subscription paid from a PHP account).
One-off transactions are **not** included: the owner enters the exact paid amount from the statement.

### Owner decisions

| # | Question | Decision |
|---|---|---|
| 1 | May the app use the internet for this? | Yes, **only** for an optional daily exchange-rate update. Everything else stays offline. |
| 2 | Where? | Recurrences only (not the + screen). |
| 3 | Which rate for an occurrence? | The rate **on the occurrence's date** (also for caught-up past occurrences). |
| 4 | Card/FX fee %? | No. The created record can be edited to the statement amount. |
| 5 | Currencies | A short list: **USD, EUR, JPY, GBP, AUD, SGD, HKD, KRW, CNY, CAD** (JPY and KRW have 0 decimals). |

### Rate sources (checked 2026-11-15)

- **Primary: Frankfurter** (`https://api.frankfurter.dev/v2/rates?base=<CUR>&quotes=<HOME>&date=<YYYY-MM-DD>`):
  no key, no quotas, central-bank reference rates, supports historical dates (weekends/holidays
  resolve to the previous business day). Query **one currency per request with the foreign currency as
  base**: `base=PHP` returns only ~5 significant digits, which is a few centavos off on large amounts.
- **Fallback: ExchangeRate-API open endpoint** (`https://open.er-api.com/v6/latest/<CUR>`): no key, latest
  rate only, daily. Terms: cache ≤ 1 request/day, show a visible "Rates By Exchange Rate API" link when
  used, no redistribution.
- **Last resort:** a rate typed by the user.

Requests carry only currency codes and a date. No user data leaves the device.

### Design

- **Home currency** is `app_settings.currency_code` (PHP by default). A recurrence in the home currency
  works exactly as today.
- `recurrences.currency_code` (NULL = home currency). `amount_minor` is in the recurrence's own currency.
- New `exchange_rates` cache: `(currency, home_currency, rate_date)` primary key, `rate_scaled`
  (integer, rate × 10⁸), `source`, `fetched_at`. Rates are never stored as floats.
- `transactions` gain nullable display columns: `original_currency`, `original_amount_minor`,
  `exchange_rate_scaled`, `rate_date`. The ledger stays single-currency: `amount_minor` and entries are
  in the home currency, so balances, budgets and analysis are unchanged.
- Conversion (exact, BigInt): `home_minor = round(foreign_minor × rate_scaled × 10^(home_exp − foreign_exp) / 10⁸)`.
- **Daily update:** on app open/foreground, if the last successful fetch is more than 24 h old and the
  device is online, fetch today's rates for the currencies used by recurrences. An occurrence due on a
  date without a cached rate fetches that date first. Network work runs **before** the synchronous
  generation transaction (Drizzle's expo-sqlite transactions can't await).
- **Offline:** use the newest cached rate on or before the occurrence date and mark the record
  "approximate rate (from <date>)". If no rate was ever downloaded for that currency, hold the occurrence
  and show "Waiting for exchange rate" on the recurrence; it is created once a rate is available or the
  user enters one.
- **UI:**
  - Recurrence form: a currency picker (home + the 10) next to the amount, and a preview like
    "≈ ₱1,018.88 at 63.72 (Nov 15)".
  - Recurrence list: "USD 15.99 · ≈ ₱1,019".
  - Records: the peso amount, plus "USD 15.99 @ 63.72" as a subtitle and in the detail card.
  - Settings → Exchange rates: last updated, "Update now", an on/off switch for internet use, and
    source attribution.
- **Backup/reset:** new columns and table are included in backups (older backups without them still
  restore). *Reset records only* keeps the rate cache; *Reset everything* clears it.
- **Transfers:** recurring transfers stay in the home currency (no currency picker); the feature is for
  income/expense subscriptions.

### As built

- Migration `0003_exchange_rates` (column adds + one table; upgrade-tested with existing data).
- `src/shared/lib/currency.ts` — currency list, `toScaledRate`, BigInt `convertMinor`.
- `src/features/exchangeRates/services/rateClient.ts` — the app's only network code (10 s timeout).
- `src/features/exchangeRates/services/exchangeRateService.ts` — cache, `resolveRate` (exact → nearest),
  `ensureRates`, daily refresh, manual rates, the internet switch (`app_settings.exchange_rates_online`).
- `recurrenceService.runRecurrences()` — prefetch rates (async) → `generateDueRecurrences()` (sync write).
- UI: currency chips + preview in the recurrence form, foreign labels in the Recurrences list and Records,
  Settings → Exchange rates, `(modals)/exchange-rate.tsx` for a manual rate.
- **Tests:** conversion maths (JPY/KRW 0 decimals), occurrence-date rate selection, offline fallback,
  hold-when-no-rate, and no network call inside a write transaction.

## Rule change (migration 0005, 2026-11-18)

`0005_recurrence_cycles.sql` is **hand-written**: SQLite can't alter CHECK constraints, so the table is
rebuilt. drizzle-kit's generated version copied columns that didn't exist yet and relied on
`PRAGMA foreign_keys=OFF` (a no-op inside the migration transaction), so `DROP TABLE` would have cleared
every `transactions.recurrence_id`. The hand-written version saves those links in a temp table and
restores them, and converts old rules (every N days → daily every N; monthly/yearly → on the start date's
day/month). `src/db/tables.ts` `upgradeLegacyRecurrenceRow` does the same for rows restored from older
backups or Recently deleted. Upgrade-tested with existing linked records.
