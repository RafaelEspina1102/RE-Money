import { db, runWrite } from "@/db/client";
import { validationError } from "@/shared/lib/errors";
import type { CurrencyFormat } from "@/shared/lib/money";

import { readAllSettings, writeSetting } from "../repositories/settingsRepository";

export type ThemePreference = "system" | "light" | "dark";

export type FirstDayOfWeek = 0 | 1;

export interface AppSettings {
  currency: CurrencyFormat;
  theme: ThemePreference;
  /** 1 = Monday, 0 = Sunday. Display-only (date pickers); periods stay calendar months. */
  firstDayOfWeek: FirstDayOfWeek;
  /** Account last used in the + screen; pre-selected next time. Category is not remembered. */
  lastAccountId: number | null;
}

export const DEFAULT_SETTINGS: AppSettings = {
  currency: { code: "PHP", symbol: "₱", exponent: 2, locale: "en-PH" },
  theme: "system",
  firstDayOfWeek: 1,
  lastAccountId: null,
};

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
