import { db, runWrite } from "@/db/client";
import { parseLocalDate, toLocalDate, todayLocalDate } from "@/shared/lib/dates";
import { formatMoney } from "@/shared/lib/money";
import { daysUntil, dueLabel } from "@/shared/lib/reminders";

import { getCreditsList } from "../../credits/services/creditService";
import { getDebtsList } from "../../debts/services/debtService";
import { getRecurrencesList } from "../../recurrences/services/recurrenceService";
import { getSavingsList } from "../../savings/services/savingsService";
import { getBackupStatus } from "../../settings/services/backupService";
import { readAllSettings, writeSetting } from "../../settings/repositories/settingsRepository";
import { getSettings, type ReminderKind } from "../../settings/services/settingsService";

/**
 * Reminders are derived, never stored: every open debt, credit, running savings
 * goal and active recurrence with a date is a candidate, and it shows once the
 * days left reach that kind's reminder setting. The key includes the date, so
 * moving a deadline makes a new (unread) reminder.
 *
 * Two small bookkeeping values live in app_settings: which reminders the user has
 * seen (red dot on the bell) and which phone notifications were already shown.
 */

const SEEN_KEY = "reminders_seen";
const PUSH_LOG_KEY = "reminder_push_log";
/** Phone notifications are shown at this local hour on the reminder day. */
const PUSH_HOUR = 9;
/** Android caps scheduled alarms per app; keep only the nearest ones. */
const MAX_SCHEDULED = 50;

/** What a reminder is about: a dated item, or the backup reminder. */
export type ReminderSource = ReminderKind | "backup";

export interface Reminder {
  key: string;
  kind: ReminderSource;
  id: number;
  icon: string;
  title: string;
  /** "Due in 3 days", "Next on Fri", ... */
  detail: string;
  /** Deadline / target / next occurrence, `YYYY-MM-DD`. */
  date: string;
  daysLeft: number;
  overdue: boolean;
  amountMinor: number;
  /** Positive amounts come in to the user (collect), negative go out (pay). */
  tone: "income" | "expense" | "neutral";
  unread: boolean;
}

interface Candidate extends Omit<Reminder, "unread" | "detail" | "daysLeft" | "overdue"> {
  remindDays: number;
  /** Fixed detail text instead of the "due in N days" one (backup). */
  detail?: string;
}

function detailOf(kind: ReminderSource, daysLeft: number): string {
  if (kind === "savings") {
    if (daysLeft < 0) return `Target date passed ${-daysLeft} ${-daysLeft === 1 ? "day" : "days"} ago`;
    if (daysLeft <= 1) return `Target date is ${daysLeft === 0 ? "today" : "tomorrow"}`;
    return `Target date in ${daysLeft} days`;
  }
  if (kind === "recurrence") return dueLabel(daysLeft, "Repeats");
  return dueLabel(daysLeft, "Due");
}

const textOf = (candidate: Candidate, daysLeft: number) => candidate.detail ?? detailOf(candidate.kind, daysLeft);

/**
 * "Time to back up": due N days after the last backup (or after the first record, if
 * never backed up). Shown until the next backup; nothing while the app has no records.
 */
function backupCandidate(every: number | null, today: string): Candidate | null {
  if (every === null) return null;
  const { lastBackupDate, firstRecordDate } = getBackupStatus();
  const base = lastBackupDate ?? firstRecordDate;
  if (!base || !firstRecordDate) return null;
  const due = parseLocalDate(base);
  due.setDate(due.getDate() + every);
  const ago = -daysUntil(base, today);
  return {
    key: `backup:${toLocalDate(due)}`,
    kind: "backup",
    id: 0,
    icon: "smartphone",
    title: "Time to back up",
    detail: lastBackupDate
      ? `Last backup ${ago <= 0 ? "today" : `${ago} ${ago === 1 ? "day" : "days"} ago`}. Export one in Settings → Backup.`
      : "No backup yet. Export one in Settings → Backup; your data lives only on this phone.",
    date: toLocalDate(due),
    amountMinor: 0,
    tone: "neutral",
    remindDays: 0,
  };
}

/** Everything with a date whose reminders are switched on, regardless of how far away. */
function collectCandidates(today: string = todayLocalDate()): Candidate[] {
  const { days, backupEvery } = getSettings().reminders;
  const out: Candidate[] = [];
  const backup = backupCandidate(backupEvery, today);
  if (backup) out.push(backup);
  if (days.debt !== null) {
    for (const debt of getDebtsList().active) {
      if (debt.settled || !debt.dueDate) continue;
      const borrowed = debt.direction === "borrowed";
      out.push({
        key: `debt:${debt.id}:${debt.dueDate}`,
        kind: "debt",
        id: debt.id,
        icon: debt.icon,
        title: debt.plan?.next
          ? `${borrowed ? "Pay" : "Collect"} installment ${debt.plan.paidCount + 1} of ${debt.plan.count}: ${debt.name}`
          : borrowed
            ? `Pay back ${debt.name}`
            : `Collect from ${debt.name}`,
        date: debt.dueDate,
        amountMinor: debt.plan?.next?.dueMinor ?? debt.outstandingMinor,
        tone: borrowed ? "expense" : "income",
        remindDays: days.debt,
      });
    }
  }
  if (days.credit !== null) {
    for (const credit of getCreditsList().active) {
      if (credit.settled || !credit.dueDate) continue;
      out.push({
        key: `credit:${credit.id}:${credit.dueDate}`,
        kind: "credit",
        id: credit.id,
        icon: credit.icon,
        title: credit.plan?.next
          ? `Pay installment ${credit.plan.paidCount + 1} of ${credit.plan.count}: ${credit.name}`
          : `Pay ${credit.name}`,
        date: credit.dueDate,
        amountMinor: credit.plan?.next?.dueMinor ?? credit.outstandingMinor,
        tone: "expense",
        remindDays: days.credit,
      });
    }
  }
  if (days.savings !== null) {
    for (const goal of getSavingsList().running) {
      if (!goal.dueDate) continue;
      out.push({
        key: `savings:${goal.id}:${goal.dueDate}`,
        kind: "savings",
        id: goal.id,
        icon: goal.icon,
        title: `Savings goal: ${goal.name}`,
        date: goal.dueDate,
        amountMinor: goal.remainingMinor,
        tone: "neutral",
        remindDays: days.savings,
      });
    }
  }
  if (days.recurrence !== null) {
    const list = getRecurrencesList();
    for (const item of [...list.transactions, ...list.transfers]) {
      if (item.nextAt === null) continue;
      const date = toLocalDate(new Date(item.nextAt));
      out.push({
        key: `recurrence:${item.id}:${date}`,
        kind: "recurrence",
        id: item.id,
        icon: item.icon,
        title: item.type === "transfer" ? `Transfer: ${item.subtitle}` : `${item.title} · ${item.subtitle}`,
        date,
        amountMinor: item.foreign?.approxHomeMinor ?? item.amountMinor,
        tone: item.type === "income" ? "income" : item.type === "expense" ? "expense" : "neutral",
        remindDays: days.recurrence,
      });
    }
  }
  return out;
}

function readSeen(raw: Record<string, string>): Set<string> {
  try {
    const parsed: unknown = JSON.parse(raw[SEEN_KEY] ?? "[]");
    return new Set(Array.isArray(parsed) ? parsed.filter((key): key is string => typeof key === "string") : []);
  } catch {
    return new Set();
  }
}

/** Reminders due now (inside their window, or overdue), soonest first. */
export function getReminders(today: string = todayLocalDate()): Reminder[] {
  const seen = readSeen(readAllSettings(db));
  return collectCandidates(today)
    .map((candidate) => ({ candidate, daysLeft: daysUntil(candidate.date, today) }))
    .filter(({ candidate, daysLeft }) => daysLeft <= candidate.remindDays)
    .map(({ candidate, daysLeft }) => {
      const { remindDays: _remindDays, detail: _detail, ...rest } = candidate;
      return {
        ...rest,
        detail: textOf(candidate, daysLeft),
        daysLeft,
        overdue: daysLeft < 0,
        unread: !seen.has(candidate.key),
      };
    })
    .sort((a, b) => a.daysLeft - b.daysLeft || a.title.localeCompare(b.title));
}

export function getUnreadReminderCount(today: string = todayLocalDate()): number {
  return getReminders(today).filter((reminder) => reminder.unread).length;
}

/** Marks the given reminders as seen. Only current keys are kept, so the list never grows. */
export async function markRemindersSeen(keys: string[]): Promise<void> {
  const current = readSeen(readAllSettings(db));
  if (keys.length === current.size && keys.every((key) => current.has(key))) return;
  await runWrite((tx) => writeSetting(tx, SEEN_KEY, JSON.stringify([...new Set(keys)].sort())));
}

// ---------- phone notifications ----------

export interface PushItem {
  key: string;
  title: string;
  body: string;
  /** When to show it (epoch ms). */
  at: number;
}

export interface PushPlan {
  /** Reminder time has passed and it was never shown: show now. */
  showNow: PushItem[];
  /** Reminder time is in the future: schedule. */
  schedule: PushItem[];
}

function readPushLog(raw: Record<string, string>): Record<string, number> {
  try {
    const parsed: unknown = JSON.parse(raw[PUSH_LOG_KEY] ?? "{}");
    if (!parsed || typeof parsed !== "object") return {};
    return Object.fromEntries(
      Object.entries(parsed).filter((entry): entry is [string, number] => typeof entry[1] === "number"),
    );
  } catch {
    return {};
  }
}

/**
 * What the phone should show. A reminder goes off at 9:00 on (date − reminder
 * days). The log remembers when each one was shown or scheduled for, so a
 * notification that already fired (even while the app was closed) is not repeated.
 */
export function getPushPlan(now: number = Date.now()): PushPlan {
  const settings = getSettings();
  const today = todayLocalDate(new Date(now));
  const log = readPushLog(readAllSettings(db));
  const plan: PushPlan = { showNow: [], schedule: [] };
  for (const candidate of collectCandidates(today)) {
    const daysLeft = daysUntil(candidate.date, today);
    if (daysLeft < 0) continue; // overdue: shown in the app, not pushed again every day
    const remindDay = parseLocalDate(candidate.date);
    remindDay.setDate(remindDay.getDate() - candidate.remindDays);
    remindDay.setHours(PUSH_HOUR, 0, 0, 0);
    const at = remindDay.getTime();
    const money = candidate.kind === "backup" ? "" : ` · ${formatMoney(candidate.amountMinor, settings.currency, "never")}`;
    if (at > now) {
      // When it goes off, exactly `remindDays` are left.
      const body = `${textOf(candidate, candidate.remindDays)}${money}`;
      plan.schedule.push({ key: candidate.key, title: candidate.title, body, at });
    } else {
      const shownAt = log[candidate.key];
      if (shownAt === undefined || shownAt > now) {
        const body = `${textOf(candidate, daysLeft)}${money}`;
        plan.showNow.push({ key: candidate.key, title: candidate.title, body, at });
      }
    }
  }
  plan.schedule.sort((a, b) => a.at - b.at);
  plan.schedule = plan.schedule.slice(0, MAX_SCHEDULED);
  return plan;
}

/** Records what was shown/scheduled; drops keys that no longer exist. */
export async function savePushLog(shown: string[], scheduled: PushItem[], now: number = Date.now()): Promise<void> {
  const raw = readAllSettings(db);
  const previous = readPushLog(raw);
  const live = new Set(collectCandidates().map((candidate) => candidate.key));
  const next: Record<string, number> = {};
  for (const [key, at] of Object.entries(previous)) if (live.has(key) && at <= now) next[key] = at;
  for (const key of shown) next[key] = now;
  for (const item of scheduled) next[item.key] = item.at;
  const serialized = JSON.stringify(next);
  if (serialized === (raw[PUSH_LOG_KEY] ?? "{}")) return;
  await runWrite((tx) => writeSetting(tx, PUSH_LOG_KEY, serialized));
}
