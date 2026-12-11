import { db, runWrite } from "@/db/client";
import { validationError } from "@/shared/lib/errors";
import type { CurrencyFormat } from "@/shared/lib/money";

import { readAllSettings, writeSetting } from "../repositories/settingsRepository";

export type ThemePreference = "system" | "light" | "dark";

export type FirstDayOfWeek = 0 | 1;

export type ReminderKind = "debt" | "credit" | "savings" | "recurrence";

/** Most days ahead a reminder can be set. */
export const MAX_REMINDER_DAYS = 60;

/** "Time to back up" every N days after the last backup (owner decision 2026-12-11). */
export const BACKUP_INTERVALS = [7, 14, 30, 60, 90] as const;

export interface ReminderPrefs {
  /** Days before the date to start reminding (0 = on the day); null = off. */
  days: Record<ReminderKind, number | null>;
  /** Remind to back up this many days after the last backup; null = off. */
  backupEvery: number | null;
  /** Also show reminders as phone notifications. */
  phone: boolean;
}

export interface AppSettings {
  currency: CurrencyFormat;
  theme: ThemePreference;
  /** 1 = Monday, 0 = Sunday. Display-only (date pickers); periods stay calendar months. */
  firstDayOfWeek: FirstDayOfWeek;
  /** Account last used in the + screen; pre-selected next time. Category is not remembered. */
  lastAccountId: number | null;
  reminders: ReminderPrefs;
}

export const DEFAULT_SETTINGS: AppSettings = {
  currency: { code: "PHP", symbol: "₱", exponent: 2, locale: "en-PH" },
  theme: "system",
  firstDayOfWeek: 1,
  lastAccountId: null,
  reminders: {
    days: { debt: 3, credit: 3, savings: 7, recurrence: 1 },
    backupEvery: 30,
    phone: true,
  },
};

const REMINDER_KEYS: Record<ReminderKind, string> = {
  debt: "reminder_days_debt",
  credit: "reminder_days_credit",
  savings: "reminder_days_savings",
  recurrence: "reminder_days_recurrence",
};

const BACKUP_REMINDER_KEY = "reminder_backup_days";

function parseBackupEvery(raw: string | undefined): number | null {
  if (raw === undefined) return DEFAULT_SETTINGS.reminders.backupEvery;
  if (raw === "off") return null;
  const days = Number(raw);
  return (BACKUP_INTERVALS as readonly number[]).includes(days) ? days : DEFAULT_SETTINGS.reminders.backupEvery;
}

function parseReminderDays(raw: string | undefined, fallback: number | null): number | null {
  if (raw === undefined) return fallback;
  if (raw === "off") return null;
  const days = Number(raw);
  return Number.isInteger(days) && days >= 0 && days <= MAX_REMINDER_DAYS ? days : fallback;
}

/** Locales offered in Settings. Formatting only; amounts are never converted. */
export const LOCALE_OPTIONS = [
  { value: "en-PH", label: "English (Philippines)" },
  { value: "fil-PH", label: "Filipino (Philippines)" },
  { value: "en-US", label: "English (United States)" },
  { value: "en-GB", label: "English (United Kingdom)" },
  { value: "en-AU", label: "English (Australia)" },
  { value: "en-SG", label: "English (Singapore)" },
] as const;

export function isValidLocale(locale: string): boolean {
  try {
    return Intl.NumberFormat.supportedLocalesOf([locale]).length > 0;
  } catch {
    return false;
  }
}

export function getSettings(): AppSettings {
  const raw = readAllSettings(db);
  const exponent = Number(raw.currency_exponent);
  const theme = raw.theme;
  return {
    currency: {
      code: raw.currency_code || DEFAULT_SETTINGS.currency.code,
      symbol: raw.currency_symbol ?? DEFAULT_SETTINGS.currency.symbol,
      exponent: Number.isInteger(exponent) && exponent >= 0 && exponent <= 3 ? exponent : 2,
      locale: raw.locale || DEFAULT_SETTINGS.currency.locale,
    },
    theme: theme === "light" || theme === "dark" ? theme : "system",
    firstDayOfWeek: raw.first_day_of_week === "0" ? 0 : 1,
    lastAccountId: Number.isSafeInteger(Number(raw.last_account_id)) && raw.last_account_id ? Number(raw.last_account_id) : null,
    reminders: {
      days: {
        debt: parseReminderDays(raw[REMINDER_KEYS.debt], DEFAULT_SETTINGS.reminders.days.debt),
        credit: parseReminderDays(raw[REMINDER_KEYS.credit], DEFAULT_SETTINGS.reminders.days.credit),
        savings: parseReminderDays(raw[REMINDER_KEYS.savings], DEFAULT_SETTINGS.reminders.days.savings),
        recurrence: parseReminderDays(raw[REMINDER_KEYS.recurrence], DEFAULT_SETTINGS.reminders.days.recurrence),
      },
      backupEvery: parseBackupEvery(raw[BACKUP_REMINDER_KEY]),
      phone: raw.reminder_phone === undefined ? DEFAULT_SETTINGS.reminders.phone : raw.reminder_phone === "true",
    },
  };
}

export interface SettingsUpdate {
  currencyCode?: string;
  currencySymbol?: string;
  theme?: ThemePreference;
  locale?: string;
  firstDayOfWeek?: FirstDayOfWeek;
}

/** Display-only changes: stored integer amounts are never rewritten. */
export async function updateSettings(update: SettingsUpdate): Promise<void> {
  const code = update.currencyCode?.trim().toUpperCase();
  if (code !== undefined && !/^[A-Z]{3}$/.test(code)) {
    throw validationError("Currency code must be three letters, e.g. PHP.", "currencyCode");
  }
  const symbol = update.currencySymbol?.trim();
  if (symbol !== undefined && (symbol.length === 0 || symbol.length > 4)) {
    throw validationError("Currency symbol must be 1–4 characters.", "currencySymbol");
  }
  if (update.locale !== undefined && !isValidLocale(update.locale)) {
    throw validationError("This language/region isn't supported on this device.", "locale");
  }
  if (update.firstDayOfWeek !== undefined && update.firstDayOfWeek !== 0 && update.firstDayOfWeek !== 1) {
    throw validationError("First day of week must be Monday or Sunday.", "firstDayOfWeek");
  }
  return runWrite((tx) => {
    if (code !== undefined) writeSetting(tx, "currency_code", code);
    if (update.locale !== undefined) writeSetting(tx, "locale", update.locale);
    if (update.firstDayOfWeek !== undefined) writeSetting(tx, "first_day_of_week", String(update.firstDayOfWeek));
    if (symbol !== undefined) writeSetting(tx, "currency_symbol", symbol);
    if (update.theme !== undefined) writeSetting(tx, "theme", update.theme);
  });
}

export interface ReminderSettingsUpdate {
  days?: Partial<Record<ReminderKind, number | null>>;
  backupEvery?: number | null;
  phone?: boolean;
}

export async function updateReminderSettings(update: ReminderSettingsUpdate): Promise<void> {
  const days = Object.entries(update.days ?? {}) as [ReminderKind, number | null][];
  for (const [kind, value] of days) {
    if (!(kind in REMINDER_KEYS)) throw validationError("Unknown reminder type.", "kind");
    if (value !== null && (!Number.isInteger(value) || value < 0 || value > MAX_REMINDER_DAYS)) {
      throw validationError(`Reminder days must be 0–${MAX_REMINDER_DAYS}.`, "days");
    }
  }
  const backupEvery = update.backupEvery;
  if (backupEvery !== undefined && backupEvery !== null && !(BACKUP_INTERVALS as readonly number[]).includes(backupEvery)) {
    throw validationError("Choose how often to be reminded to back up.", "backupEvery");
  }
  return runWrite((tx) => {
    for (const [kind, value] of days) writeSetting(tx, REMINDER_KEYS[kind], value === null ? "off" : String(value));
    if (backupEvery !== undefined) writeSetting(tx, BACKUP_REMINDER_KEY, backupEvery === null ? "off" : String(backupEvery));
    if (update.phone !== undefined) writeSetting(tx, "reminder_phone", String(update.phone));
  });
}
