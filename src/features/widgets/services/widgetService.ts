import { db, runWrite } from "@/db/client";
import { getAccountsList } from "@/features/accounts/services/accountService";
import { readAllSettings, writeSetting } from "@/features/settings/repositories/settingsRepository";
import { getSettings, type ThemePreference } from "@/features/settings/services/settingsService";
import { validationError } from "@/shared/lib/errors";
import type { CurrencyFormat } from "@/shared/lib/money";

/**
 * Home-screen balance widget (owner request 2026-12-11). Each placed widget has its own
 * choice, stored in `app_settings` as `widget_<Android widget id>`: the Total balance, or
 * one or more accounts. Nothing financial is stored; balances are read like the Accounts tab.
 *
 * The row is not deleted when the widget is removed from the home screen: it is device
 * state, not a record, so it never goes to the bin, and Android doesn't reuse widget ids.
 */

/** Must match the widget `name` in app.json (react-native-android-widget plugin). */
export const BALANCE_WIDGET = "Balance";

/**
 * `hideAmounts` (owner request 2026-12-11): the widget shows •••••• instead of amounts until
 * its Show button is tapped (then for `REVEAL_SECONDS`).
 */
export type WidgetConfig = ({ mode: "total" } | { mode: "accounts"; accountIds: number[] }) & { hideAmounts: boolean };

const DEFAULT_CONFIG: WidgetConfig = { mode: "total", hideAmounts: false };

/** How long Show reveals a hidden widget's amounts. */
export const REVEAL_SECONDS = 10;

/** `clickAction`s the widget sends to `widgetTaskHandler`. */
export const WIDGET_ACTIONS = { reveal: "REVEAL_AMOUNTS", hide: "HIDE_AMOUNTS" } as const;

const keyOf = (widgetId: number) => `widget_${widgetId}`;

function parseConfig(raw: string | undefined): WidgetConfig {
  if (!raw) return DEFAULT_CONFIG;
  try {
    const value: unknown = JSON.parse(raw);
    if (typeof value !== "object" || value === null) return DEFAULT_CONFIG;
    const { mode, accountIds, hideAmounts } = value as { mode?: unknown; accountIds?: unknown; hideAmounts?: unknown };
    const hide = hideAmounts === true;
    if (mode === "accounts" && Array.isArray(accountIds)) {
      const ids = accountIds.filter((id): id is number => Number.isSafeInteger(id));
      if (ids.length > 0) return { mode: "accounts", accountIds: ids, hideAmounts: hide };
    }
    return { mode: "total", hideAmounts: hide };
  } catch {
    return DEFAULT_CONFIG;
  }
}

export function getWidgetConfig(widgetId: number): WidgetConfig {
  return parseConfig(readAllSettings(db)[keyOf(widgetId)]);
}

export async function saveWidgetConfig(widgetId: number, config: WidgetConfig): Promise<void> {
  const hideAmounts = config.hideAmounts === true;
  let clean: WidgetConfig = { mode: "total", hideAmounts };
  if (config.mode === "accounts") {
    const list = getAccountsList();
    const active = new Set([...list.active, ...list.credit].map((account) => account.id));
    const ids = [...new Set(config.accountIds)].filter((id) => active.has(id));
    if (ids.length === 0) throw validationError("Choose at least one account.", "accounts");
    clean = { mode: "accounts", accountIds: ids, hideAmounts };
  }
  await runWrite((tx) => writeSetting(tx, keyOf(widgetId), JSON.stringify(clean)));
}

/** One line for Settings → Home-screen widget, e.g. "Total balance" or "Cash, GCash". */
export function describeWidget(widgetId: number): string {
  const config = getWidgetConfig(widgetId);
  const hidden = config.hideAmounts ? " · amounts hidden" : "";
  if (config.mode === "total") return `Total balance${hidden}`;
  const list = getAccountsList();
  const names = [...list.active, ...list.credit]
    .filter((account) => config.accountIds.includes(account.id))
    .map((account) => account.name);
  return `${names.length > 0 ? names.join(", ") : "Total balance (the chosen accounts were removed)"}${hidden}`;
}

export interface WidgetAccountLine {
  id: number;
  name: string;
  color: string;
  balanceMinor: number;
  credit: boolean;
}

export interface BalanceWidgetData {
  /** "Total balance", the account's name, or "3 accounts". */
  title: string;
  amountMinor: number;
  /** Small text under the amount, e.g. "Available credit". */
  caption: string | null;
  /** One line per account when the widget shows two or more. */
  lines: WidgetAccountLine[];
  /** The + Expense button opens the + screen with this account (only when the widget shows one account). */
  quickAddAccountId: number | null;
  /** Show •••••• instead of amounts (until Show is tapped). */
  hideAmounts: boolean;
  currency: CurrencyFormat;
  theme: ThemePreference;
}

/**
 * What a widget shows, as of today (same balances as the Accounts tab).
 * - Total balance: active regular accounts, credit cards excluded (as everywhere in the app).
 * - Accounts: each chosen account; the headline adds up the regular ones, or the available
 *   credit when only cards are chosen. Accounts deleted or archived since are left out; if none
 *   are left, the widget falls back to the Total balance.
 */
export function getBalanceWidgetData(widgetId: number): BalanceWidgetData {
  const settings = getSettings();
  const config = getWidgetConfig(widgetId);
  const list = getAccountsList();
  const base = { currency: settings.currency, theme: settings.theme, hideAmounts: config.hideAmounts };
  const total = list.active.reduce((sum, account) => sum + account.balanceMinor, 0);

  const chosen =
    config.mode === "accounts"
      ? [...list.active, ...list.credit].filter((account) => config.accountIds.includes(account.id))
      : [];
  if (chosen.length === 0) {
    return {
      ...base,
      title: "Total balance",
      amountMinor: total,
      caption: config.mode === "accounts" ? "The chosen accounts were removed" : null,
      lines: [],
      quickAddAccountId: null,
    };
  }

  const lines = chosen.map<WidgetAccountLine>((account) => ({
    id: account.id,
    name: account.name,
    color: account.color,
    balanceMinor: account.balanceMinor,
    credit: account.kind === "credit",
  }));
  const regular = lines.filter((line) => !line.credit);
  if (lines.length === 1) {
    const [only] = lines;
    return {
      ...base,
      title: only.name,
      amountMinor: only.balanceMinor,
      caption: only.credit ? "Available credit" : null,
      lines: [],
      quickAddAccountId: only.id,
    };
  }
  const sum = (items: WidgetAccountLine[]) => items.reduce((acc, line) => acc + line.balanceMinor, 0);
  return {
    ...base,
    title: `${lines.length} accounts`,
    amountMinor: regular.length > 0 ? sum(regular) : sum(lines),
    caption:
      regular.length === 0 ? "Available credit" : regular.length < lines.length ? "Credit cards not included" : null,
    lines,
    quickAddAccountId: null,
  };
}
