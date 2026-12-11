import { notifyDatabaseChanged } from "@/db/changes";

/**
 * Settings → Reload: lets the user recover a section (or the whole app) after an
 * error without restarting. A reload never changes data. It:
 *  - re-runs every live read (`notifyDatabaseChanged`),
 *  - retries screens of that section that are showing the error screen
 *    (`ScreenErrorBoundary` listens), and
 *  - re-runs the section's background job, if it has one (recurrences, phone
 *    reminders, bin clean-up — their runners listen via `onReload`).
 */
export const RELOAD_SECTIONS = [
  { id: "records", label: "Records", paths: ["/records", "/record", "/transaction"] },
  { id: "accounts", label: "Accounts", paths: ["/accounts", "/account"] },
  { id: "categories", label: "Categories", paths: ["/categories", "/category", "/category-overview"] },
  { id: "budget", label: "Budget", paths: ["/budget", "/budget-limit", "/budget-copy"] },
  { id: "analysis", label: "Analysis", paths: ["/analysis"] },
  { id: "debts", label: "Debt and credit", paths: ["/debts", "/debt", "/debt-detail", "/credit", "/payment"] },
  { id: "savings", label: "Savings", paths: ["/savings", "/savings-goal", "/savings-detail", "/savings-transfer"] },
  { id: "upcoming", label: "Upcoming", paths: ["/upcoming"] },
  { id: "widget", label: "Home-screen widget", description: "Redraws the balance widgets.", paths: ["/widget"] },
  {
    id: "recurrences",
    label: "Recurrences",
    description: "Also adds any due recurring records now.",
    paths: ["/recurrences", "/recurrence"],
  },
  {
    id: "notifications",
    label: "Notifications",
    description: "Also re-schedules phone reminders.",
    paths: ["/notifications"],
  },
  {
    id: "recently-deleted",
    label: "Recently deleted",
    description: "Also removes items older than 2 days.",
    paths: ["/recently-deleted"],
  },
  { id: "settings", label: "Settings", paths: ["/settings", "/reset", "/exchange-rate", "/about", "/tutorial", "/csv-export"] },
] as const satisfies readonly { id: string; label: string; description?: string; paths: readonly string[] }[];

export type ReloadSection = (typeof RELOAD_SECTIONS)[number]["id"];
export type ReloadTarget = ReloadSection | "everything";

export interface ReloadSignal {
  target: ReloadTarget;
  /** Increases on every reload, so the same target twice is still a new signal. */
  count: number;
}

type Handler = (target: ReloadTarget) => void | Promise<unknown>;

const handlers = new Set<Handler>();
const signalListeners = new Set<() => void>();
let signal: ReloadSignal | null = null;

/** Registers a background job to re-run on reload. Returns an unsubscribe function. */
export function onReload(handler: Handler): () => void {
  handlers.add(handler);
  return () => {
    handlers.delete(handler);
  };
}

export function subscribeReloadSignal(listener: () => void): () => void {
  signalListeners.add(listener);
  return () => {
    signalListeners.delete(listener);
  };
}

export function getReloadSignal(): ReloadSignal | null {
  return signal;
}

/** True if a screen at `pathname` belongs to what `target` reloads. */
export function reloadCovers(target: ReloadTarget, pathname: string): boolean {
  if (target === "everything") return true;
  const section = RELOAD_SECTIONS.find((item) => item.id === target);
  return section?.paths.some((path) => pathname === path || pathname.startsWith(`${path}/`)) ?? false;
}

/** Reloads a section, or everything. Resolves when its background jobs finish; returns how many failed. */
export async function reload(target: ReloadTarget): Promise<{ failed: number }> {
  signal = { target, count: (signal?.count ?? 0) + 1 };
  for (const listener of [...signalListeners]) listener();
  notifyDatabaseChanged();
  const results = await Promise.allSettled([...handlers].map(async (handler) => handler(target)));
  return { failed: results.filter((result) => result.status === "rejected").length };
}
