import { db, type DbExecutor, runWrite } from "@/db/client";
import type { RecurrenceType } from "@/db/schema";
import { toLocalDate } from "@/shared/lib/dates";
import { invalidStateError, notFoundError, validationError } from "@/shared/lib/errors";
import {
  describeRule,
  END_OF_MONTH,
  MAX_INTERVAL,
  nextOccurrenceAfter,
  type RecurrenceCycle,
  type RecurrenceRule,
} from "@/shared/lib/recurrence";
import { optionalLocalDate } from "@/shared/lib/validation";
import {
  convertMinor,
  findForeignCurrency,
  FOREIGN_CURRENCIES,
  type ForeignCurrency,
  formatForeign,
  formatScaledRate,
} from "@/shared/lib/currency";

import { findAccount } from "../../accounts/repositories/accountRepository";
import { findCategory } from "../../categories/repositories/categoryRepository";
import {
  ensureRates,
  homeCurrencyCode,
  refreshDailyRates,
  resolveRate,
  type RateNeed,
} from "../../exchangeRates/services/exchangeRateService";
import { readAllSettings } from "../../settings/repositories/settingsRepository";
import {
  buildOrdinaryCommand,
  defaultCreditDeadline,
  insertOrdinaryTransaction,
  type TransactionInput,
} from "../../transactions/services/transactionService";
import {
  deleteRecurrenceRow,
  findRecurrence,
  insertRecurrence,
  listRecurrenceRows,
  type RecurrenceRow,
  updateRecurrenceRow,
} from "../repositories/recurrenceRepository";
import { captureToTrash, snapshotRows } from "../../trash/services/trashService";
import { sql } from "drizzle-orm";

/** Safety cap per run so a mistaken "every day since 1990" can't freeze the app. */
const MAX_OCCURRENCES_PER_RUN = 1000;

const ruleOf = (row: Pick<RecurrenceRow, "frequency" | "intervalCount" | "weekday" | "monthDay" | "month">): RecurrenceRule => ({
  cycle: row.frequency,
  interval: row.intervalCount,
  weekday: row.weekday,
  monthDay: row.monthDay,
  month: row.month,
});

/** Next occurrence still to be created, or null when the end date has passed. */
function pendingOccurrence(row: RecurrenceRow): number | null {
  const next = nextOccurrenceAfter(row.startAt, ruleOf(row), row.lastOccurrenceAt);
  if (row.endDate !== null && toLocalDate(new Date(next)) > row.endDate) return null;
  return next;
}

/** The recurrence's foreign currency, or null when it is in the home currency. */
function foreignOf(row: Pick<RecurrenceRow, "currencyCode">, home: string): ForeignCurrency | null {
  if (!row.currencyCode || row.currencyCode === home) return null;
  return findForeignCurrency(row.currencyCode) ?? null;
}

function homeExponent(ex: DbExecutor): number {
  const value = Number(readAllSettings(ex).currency_exponent);
  return Number.isInteger(value) && value >= 0 && value <= 3 ? value : 2;
}

/** Due occurrences not yet created (capped), oldest first. */
function dueOccurrences(row: RecurrenceRow, now: number, cap = 120): number[] {
  const due: number[] = [];
  let current: RecurrenceRow = row;
  for (let i = 0; i < cap; i += 1) {
    const next = pendingOccurrence(current);
    if (next === null || next > now) break;
    due.push(next);
    current = { ...current, lastOccurrenceAt: next };
  }
  return due;
}

/** Why a recurrence can't create transactions right now, if anything. */
function blockedReason(ex: DbExecutor, row: RecurrenceRow): string | null {
  for (const id of [row.accountId, row.toAccountId]) {
    if (id === null) continue;
    const account = findAccount(ex, id);
    if (!account || account.archivedAt !== null) return "Paused: an account it uses is archived.";
  }
  if (row.categoryId !== null) {
    const category = findCategory(ex, row.categoryId);
    if (!category || category.archivedAt !== null) return "Paused: its category is archived.";
  }
  return null;
}

function toInput(row: RecurrenceRow, occurredAt: number): TransactionInput {
  return {
    type: row.type,
    amountMinor: row.amountMinor,
    accountId: row.accountId,
    toAccountId: row.toAccountId,
    categoryId: row.categoryId,
    occurredAt,
    note: row.note ?? "",
  };
}

/**
 * Creates every occurrence that is due (date ≤ now), catching up missed ones,
 * like MoneyWallet's recurrence service. Each occurrence is an ordinary
 * transaction with `recurrence_id` set; the idempotency key makes a repeat run
 * unable to create the same occurrence twice. Must run inside `runWrite`.
 */
function generateDue(ex: DbExecutor, now: number, onlyId?: number): number {
  let created = 0;
  const home = homeCurrencyCode(ex);
  const homeExp = homeExponent(ex);
  for (const row of listRecurrenceRows(ex)) {
    if (onlyId !== undefined && row.id !== onlyId) continue;
    if (blockedReason(ex, row)) continue;
    let last = row.lastOccurrenceAt;
    let count = 0;
    let current: RecurrenceRow = row;
    for (;;) {
      const next = pendingOccurrence(current);
      if (next === null || next > now || count >= MAX_OCCURRENCES_PER_RUN) break;
      const foreign = foreignOf(row, home);
      let input = toInput(row, next);
      let conversion = {};
      if (foreign) {
        // Rate on the occurrence's own date (owner decision); nearest cached rate when offline.
        const date = toLocalDate(new Date(next));
        const rate = resolveRate(ex, foreign.code, home, date);
        if (!rate) break; // Hold until a rate is downloaded or entered.
        const homeAmount = Math.max(1, convertMinor(row.amountMinor, rate.rateScaled, foreign.exponent, homeExp));
        input = { ...input, amountMinor: homeAmount };
        conversion = {
          originalCurrency: foreign.code,
          originalAmountMinor: row.amountMinor,
          exchangeRateScaled: rate.rateScaled,
          rateDate: rate.rateDate,
        };
      }
      // From a credit account this also creates its credit, due a month after the occurrence.
      insertOrdinaryTransaction(
        ex,
        buildOrdinaryCommand(ex, input),
        { ...conversion, recurrenceId: row.id, idempotencyKey: `recurrence:${row.id}:${next}` },
        defaultCreditDeadline(toLocalDate(new Date(next))),
      );
      last = next;
      count += 1;
      current = { ...current, lastOccurrenceAt: last };
    }
    if (count > 0) updateRecurrenceRow(ex, row.id, { lastOccurrenceAt: last });
    created += count;
  }
  return created;
}

/** Runs the generator on its own (database only). Returns how many were created. */
export async function generateDueRecurrences(now: number = Date.now()): Promise<number> {
  return runWrite((tx) => generateDue(tx, now));
}

export interface ConversionPreview {
  homeCode: string;
  homeMinor: number | null;
  rateLabel: string;
  rateDate: string;
  approximate: boolean;
  source: string;
}

/** Today's conversion for the form preview, or null when no rate is cached yet. */
export function getConversionPreview(currencyCode: string | null, amountMinor: number | null): ConversionPreview | null {
  const home = homeCurrencyCode();
  const foreign = foreignOf({ currencyCode }, home);
  if (!foreign) return null;
  const rate = resolveRate(db, foreign.code, home, toLocalDate(new Date()));
  if (!rate) return null;
  return {
    homeCode: home,
    homeMinor: amountMinor && amountMinor > 0 ? convertMinor(amountMinor, rate.rateScaled, foreign.exponent, homeExponent(db)) : null,
    rateLabel: formatScaledRate(rate.rateScaled),
    rateDate: rate.rateDate,
    approximate: rate.approximate,
    source: rate.source,
  };
}

/** Currencies the form can offer: the home currency first, then the short list without it. */
export function getCurrencyChoices(): { code: string; symbol: string; exponent: number; isHome: boolean }[] {
  const raw = readAllSettings(db);
  const home = homeCurrencyCode();
  return [
    { code: home, symbol: raw.currency_symbol ?? "", exponent: homeExponent(db), isHome: true },
    ...FOREIGN_CURRENCIES.filter((currency) => currency.code !== home).map((currency) => ({
      code: currency.code,
      symbol: currency.symbol,
      exponent: currency.exponent,
      isHome: false,
    })),
  ];
}

/** Foreign currencies used by any recurrence. */
export function getForeignCurrenciesInUse(): string[] {
  const home = homeCurrencyCode();
  return [...new Set(listRecurrenceRows(db).map((row) => foreignOf(row, home)?.code).filter((code): code is string => !!code))];
}

/**
 * App open / foreground / after saving: download the rates due occurrences need
 * (and today's rates once a day), then create due occurrences. Network happens
 * before the write transaction, never inside it.
 */
export async function runRecurrences(options: { now?: number; forceDailyRates?: boolean } = {}): Promise<number> {
  const now = options.now ?? Date.now();
  const home = homeCurrencyCode();
  const needs: RateNeed[] = [];
  for (const row of listRecurrenceRows(db)) {
    const foreign = foreignOf(row, home);
    if (!foreign || blockedReason(db, row)) continue;
    for (const at of dueOccurrences(row, now)) needs.push({ currency: foreign.code, date: toLocalDate(new Date(at)) });
  }
  try {
    await ensureRates(needs);
    await refreshDailyRates(getForeignCurrenciesInUse(), options.forceDailyRates);
  } catch (error) {
    if (__DEV__) console.warn("Exchange rate update failed", error);
  }
  return generateDueRecurrences(now);
}

// ---------- reads ----------

export interface RecurrenceView {
  id: number;
  type: RecurrenceType;
  title: string;
  subtitle: string;
  icon: string;
  color: string;
  amountMinor: number;
  ruleLabel: string;
  nextAt: number | null;
  endDate: string | null;
  ended: boolean;
  blocked: string | null;
  note: string | null;
  /** Foreign-currency recurrence: e.g. "USD 15.99" and today's approximate home amount. */
  foreign: { label: string; approxHomeMinor: number | null; approximateRateDate: string | null } | null;
}

export interface RecurrencesList {
  transactions: RecurrenceView[];
  transfers: RecurrenceView[];
}

export function getRecurrencesList(): RecurrencesList {
  const home = homeCurrencyCode();
  const homeExp = homeExponent(db);
  const today = toLocalDate(new Date());
  const views = listRecurrenceRows(db).map<RecurrenceView>((row) => {
    const account = findAccount(db, row.accountId);
    const to = row.toAccountId !== null ? findAccount(db, row.toAccountId) : undefined;
    const category = row.categoryId !== null ? findCategory(db, row.categoryId) : undefined;
    const nextAt = pendingOccurrence(row);
    const foreign = foreignOf(row, home);
    const rate = foreign ? resolveRate(db, foreign.code, home, today) : null;
    const waiting = foreign !== null && rate === null && nextAt !== null && nextAt <= Date.now();
    return {
      id: row.id,
      type: row.type,
      title: row.type === "transfer" ? "Transfer" : (category?.name ?? "Category"),
      subtitle: row.type === "transfer" ? `${account?.name ?? "Account"} → ${to?.name ?? "Account"}` : (account?.name ?? "Account"),
      icon: row.type === "transfer" ? "arrow-left-right" : (category?.icon ?? "tag"),
      color: row.type === "transfer" ? "#78909C" : (category?.color ?? "#78909C"),
      amountMinor: row.amountMinor,
      ruleLabel: describeRule(ruleOf(row)),
      nextAt,
      endDate: row.endDate,
      ended: nextAt === null,
      blocked: blockedReason(db, row) ?? (waiting ? "Waiting for exchange rate (connect to the internet or enter one in Settings)." : null),
      note: row.note,
      foreign: foreign
        ? {
            label: formatForeign(row.amountMinor, foreign),
            approxHomeMinor: rate ? convertMinor(row.amountMinor, rate.rateScaled, foreign.exponent, homeExp) : null,
            approximateRateDate: rate?.approximate ? rate.rateDate : null,
          }
        : null,
    };
  });
  // Active ones first, soonest next occurrence first.
  views.sort((a, b) => Number(a.ended) - Number(b.ended) || (a.nextAt ?? 0) - (b.nextAt ?? 0));
  return {
    transactions: views.filter((view) => view.type !== "transfer"),
    transfers: views.filter((view) => view.type === "transfer"),
  };
}

export interface UpcomingOccurrence {
  recurrenceId: number;
  type: RecurrenceType;
  /** When it will be created (epoch ms). */
  at: number;
  title: string;
  subtitle: string;
  icon: string;
  color: string;
  /** Home-currency amount; for a foreign one today's approximate value, or null when no rate is known. */
  amountMinor: number | null;
  approximate: boolean;
  fromCredit: boolean;
  toCredit: boolean;
  blocked: string | null;
}

/**
 * Every occurrence each recurrence will create from now until `untilMs`
 * (Upcoming view). Read-only; capped per recurrence.
 */
export function listUpcomingOccurrences(untilMs: number, now: number = Date.now(), capPerRecurrence = 120): UpcomingOccurrence[] {
  const list = getRecurrencesList();
  const views = new Map([...list.transactions, ...list.transfers].map((view) => [view.id, view]));
  const out: UpcomingOccurrence[] = [];
  for (const row of listRecurrenceRows(db)) {
    const view = views.get(row.id);
    if (!view) continue;
    const fromCredit = findAccount(db, row.accountId)?.kind === "credit";
    const toCredit = row.toAccountId !== null && findAccount(db, row.toAccountId)?.kind === "credit";
    const amountMinor = view.foreign ? view.foreign.approxHomeMinor : row.amountMinor;
    // Start from now: anything already due is created on the next app open/foreground.
    let current: RecurrenceRow = { ...row, lastOccurrenceAt: Math.max(row.lastOccurrenceAt ?? now - 1, now - 1) };
    for (let i = 0; i < capPerRecurrence; i += 1) {
      const next = pendingOccurrence(current);
      if (next === null || next > untilMs) break;
      current = { ...current, lastOccurrenceAt: next };
      out.push({
        recurrenceId: row.id,
        type: row.type,
        at: next,
        title: view.title,
        subtitle: view.subtitle,
        icon: view.icon,
        color: view.color,
        amountMinor,
        approximate: view.foreign !== null,
        fromCredit,
        toCredit,
        blocked: view.blocked,
      });
    }
  }
  return out;
}

export interface RecurrenceForm {
  id: number;
  type: RecurrenceType;
  amountMinor: number;
  accountId: number;
  toAccountId: number | null;
  categoryId: number | null;
  note: string;
  cycle: RecurrenceCycle;
  interval: number;
  weekday: number | null;
  monthDay: number | null;
  month: number | null;
  startAt: number;
  endDate: string | null;
  lastOccurrenceAt: number | null;
  currencyCode: string | null;
}

export function getRecurrenceForm(id: number): RecurrenceForm {
  const row = findRecurrence(db, id);
  if (!row) throw notFoundError("recurrence");
  return {
    id: row.id,
    type: row.type,
    amountMinor: row.amountMinor,
    accountId: row.accountId,
    toAccountId: row.toAccountId,
    categoryId: row.categoryId,
    note: row.note ?? "",
    cycle: row.frequency,
    interval: row.intervalCount,
    weekday: row.weekday,
    monthDay: row.monthDay,
    month: row.month,
    startAt: row.startAt,
    endDate: row.endDate,
    lastOccurrenceAt: row.lastOccurrenceAt,
    currencyCode: row.currencyCode,
  };
}

// ---------- writes ----------

export interface RecurrenceInput extends Omit<TransactionInput, "occurredAt"> {
  /** "Starts on" date and time; the first occurrence is the first matching date on or after it. */
  startAt: number;
  cycle: RecurrenceCycle | null;
  /** Every N days/weeks/months/years. */
  interval: number | null;
  /** Weekly: 0 = Sunday … 6 = Saturday. */
  weekday: number | null;
  /** Monthly/yearly: 1–31 or END_OF_MONTH (-1). */
  monthDay: number | null;
  /** Yearly: 1–12. */
  month: number | null;
  endDate: string | null;
  /** Foreign currency code from the short list, or null for the home currency. */
  currencyCode: string | null;
}

function cleanCurrency(code: string | null, home: string): string | null {
  if (!code || code === home) return null;
  if (!findForeignCurrency(code)) throw validationError("Choose a currency from the list.", "currency");
  return code;
}

/** Validates the owner's rule set (2026-11-18): daily / weekly / monthly / yearly, every N. */
function cleanSchedule(input: RecurrenceInput) {
  const cycle = input.cycle;
  if (cycle !== "daily" && cycle !== "weekly" && cycle !== "monthly" && cycle !== "yearly") {
    throw validationError("Choose how often it repeats.", "cycle");
  }
  const interval = input.interval;
  if (interval === null || !Number.isInteger(interval) || interval < 1 || interval > MAX_INTERVAL) {
    throw validationError(`"Every" must be a whole number from 1 to ${MAX_INTERVAL}.`, "interval");
  }
  let weekday: number | null = null;
  let monthDay: number | null = null;
  let month: number | null = null;
  if (cycle === "weekly") {
    if (input.weekday === null || !Number.isInteger(input.weekday) || input.weekday < 0 || input.weekday > 6) {
      throw validationError("Choose the day of the week.", "weekday");
    }
    weekday = input.weekday;
  }
  if (cycle === "monthly" || cycle === "yearly") {
    const day = input.monthDay;
    if (day === null || !Number.isInteger(day) || (day !== END_OF_MONTH && (day < 1 || day > 31))) {
      throw validationError("Choose the day of the month, or End of month.", "monthDay");
    }
    monthDay = day;
  }
  if (cycle === "yearly") {
    if (input.month === null || !Number.isInteger(input.month) || input.month < 1 || input.month > 12) {
      throw validationError("Choose the month.", "month");
    }
    month = input.month;
  }
  const endDate = optionalLocalDate(input.endDate);
  if (endDate !== null && endDate < toLocalDate(new Date(input.startAt))) {
    throw validationError("The end date can't be before the start date.", "endDate");
  }
  return { frequency: cycle, intervalCount: interval, weekday, monthDay, month, endDate };
}

/** Saves a recurrence and immediately creates any occurrences already due. */
export async function createRecurrence(input: RecurrenceInput): Promise<number> {
  const schedule = cleanSchedule(input);
  return runWrite((tx) => {
    // Same rules as a one-off transaction (amount, accounts, category kind).
    const { header } = buildOrdinaryCommand(tx, { ...input, occurredAt: input.startAt });
    const currencyCode = cleanCurrency(input.currencyCode, homeCurrencyCode(tx));
    const id = insertRecurrence(tx, {
      type: input.type,
      amountMinor: header.amountMinor,
      currencyCode,
      // buildOrdinaryCommand has already verified the account exists and is active.
      accountId: input.accountId as number,
      toAccountId: input.type === "transfer" ? input.toAccountId : null,
      categoryId: header.categoryId,
      note: header.note,
      frequency: schedule.frequency,
      intervalCount: schedule.intervalCount,
      weekday: schedule.weekday,
      monthDay: schedule.monthDay,
      month: schedule.month,
      startAt: input.startAt,
      endDate: schedule.endDate,
    });
    generateDue(tx, Date.now(), id);
    return id;
  });
}

/**
 * Edits the template. Transactions already created are not changed (edit them
 * in Records). Future occurrences follow the new schedule, starting after the
 * last one already created, so nothing is created twice.
 */
export async function updateRecurrence(id: number, input: RecurrenceInput): Promise<void> {
  const schedule = cleanSchedule(input);
  return runWrite((tx) => {
    const row = findRecurrence(tx, id);
    if (!row) throw notFoundError("recurrence");
    if (row.type !== input.type) {
      throw invalidStateError("The type of a recurrence can't change. Create a new one instead.");
    }
    const keepAccounts = [row.accountId, row.toAccountId].filter((value): value is number => value !== null);
    const { header } = buildOrdinaryCommand(
      tx,
      { ...input, occurredAt: input.startAt },
      { categoryId: row.categoryId, accountIds: keepAccounts },
    );
    updateRecurrenceRow(tx, id, {
      amountMinor: header.amountMinor,
      currencyCode: cleanCurrency(input.currencyCode, homeCurrencyCode(tx)),
      accountId: input.accountId as number,
      toAccountId: input.type === "transfer" ? input.toAccountId : null,
      categoryId: header.categoryId,
      note: header.note,
      frequency: schedule.frequency,
      intervalCount: schedule.intervalCount,
      weekday: schedule.weekday,
      monthDay: schedule.monthDay,
      month: schedule.month,
      startAt: input.startAt,
      endDate: schedule.endDate,
    });
    generateDue(tx, Date.now(), id);
  });
}

/** Stops future occurrences. Transactions it already created stay in Records. */
export async function deleteRecurrence(id: number): Promise<void> {
  return runWrite((tx) => {
    const row = findRecurrence(tx, id);
    if (!row) throw notFoundError("recurrence");
    const created = tx.all<{ id: number }>(sql`SELECT id FROM transactions WHERE recurrence_id = ${id}`).map((r) => r.id);
    const category = row.categoryId !== null ? findCategory(tx, row.categoryId) : undefined;
    captureToTrash(
      tx,
      {
        kind: "recurrence",
        title: `Recurrence · ${row.type === "transfer" ? "Transfer" : (category?.name ?? "Category")}`,
        subtitle: describeRule(ruleOf(row)),
        amountMinor: row.currencyCode ? null : row.amountMinor,
      },
      {
        rows: { recurrences: snapshotRows(tx, "recurrences", [id]) },
        // Re-link the transactions it already created.
        updates: [{ table: "transactions", ids: created, set: { recurrence_id: id } }],
      },
    );
    deleteRecurrenceRow(tx, id);
  });
}
