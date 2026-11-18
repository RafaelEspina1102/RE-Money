/**
 * Recurrence date maths (pure; no clock, no database). Owner rules (2026-11-18):
 * - daily: every N days
 * - weekly: on a chosen weekday, every N weeks
 * - monthly: on a chosen day (1–31) or the end of the month, every N months
 * - yearly: on a chosen month and day (or end of that month), every N years
 * The first occurrence is the first matching date on or after the start date;
 * all occurrences keep the start's local time of day. A day that doesn't exist
 * in a month (e.g. 31 in April, 29–31 in February) uses that month's last day.
 */

export type RecurrenceCycle = "daily" | "weekly" | "monthly" | "yearly";

/** `monthDay` value meaning "last day of the month". */
export const END_OF_MONTH = -1;
export const MAX_INTERVAL = 999;

export interface RecurrenceRule {
  cycle: RecurrenceCycle;
  /** Every N days/weeks/months/years (N ≥ 1). */
  interval: number;
  /** Weekly: 0 = Sunday … 6 = Saturday. */
  weekday: number | null;
  /** Monthly/yearly: 1–31, or END_OF_MONTH. */
  monthDay: number | null;
  /** Yearly: 1–12. */
  month: number | null;
}

const daysInMonth = (year: number, monthIndex: number) => new Date(year, monthIndex + 1, 0).getDate();

const dayFor = (monthDay: number | null, year: number, monthIndex: number) => {
  const last = daysInMonth(year, monthIndex);
  return monthDay === null || monthDay === END_OF_MONTH ? last : Math.min(monthDay, last);
};

/** The k-th candidate date (k ≥ 0), before skipping ones earlier than the start. */
function candidate(startMs: number, rule: RecurrenceRule, k: number): number {
  const start = new Date(startMs);
  const result = new Date(startMs);
  const n = Math.max(1, rule.interval);
  switch (rule.cycle) {
    case "daily":
      // setDate keeps the local wall-clock time across DST changes.
      result.setDate(start.getDate() + k * n);
      return result.getTime();
    case "weekly": {
      const offset = (((rule.weekday ?? start.getDay()) - start.getDay()) + 7) % 7;
      result.setDate(start.getDate() + offset + k * 7 * n);
      return result.getTime();
    }
    case "monthly": {
      const total = start.getMonth() + k * n;
      const year = start.getFullYear() + Math.floor(total / 12);
      const month = ((total % 12) + 12) % 12;
      result.setFullYear(year, month, dayFor(rule.monthDay, year, month));
      return result.getTime();
    }
    case "yearly": {
      const year = start.getFullYear() + k * n;
      const month = (rule.month ?? start.getMonth() + 1) - 1;
      result.setFullYear(year, month, dayFor(rule.monthDay, year, month));
      return result.getTime();
    }
  }
}

/** 1 when the first candidate falls before the start date and must be skipped. */
const skip = (startMs: number, rule: RecurrenceRule) => (candidate(startMs, rule, 0) < startMs ? 1 : 0);

/** The nth occurrence (n = 0 is the first one on or after the start), as epoch ms. */
export function occurrenceAt(startMs: number, rule: RecurrenceRule, n: number): number {
  return candidate(startMs, rule, n + skip(startMs, rule));
}

/**
 * First occurrence strictly after `afterMs`, or the first occurrence when
 * nothing has been created yet (`afterMs` null).
 */
export function nextOccurrenceAfter(startMs: number, rule: RecurrenceRule, afterMs: number | null): number {
  const first = occurrenceAt(startMs, rule, 0);
  if (afterMs === null || afterMs < first) return first;
  const n = Math.max(1, rule.interval);
  const start = new Date(startMs);
  const after = new Date(afterMs);
  let estimate: number;
  if (rule.cycle === "daily" || rule.cycle === "weekly") {
    const step = (rule.cycle === "daily" ? 1 : 7) * n * 86_400_000;
    estimate = Math.floor((afterMs - first) / step);
  } else {
    const months = (after.getFullYear() - start.getFullYear()) * 12 + (after.getMonth() - start.getMonth());
    estimate = Math.floor(months / (rule.cycle === "monthly" ? n : 12 * n)) - 1;
  }
  let k = Math.max(0, estimate);
  // Correct the estimate for DST and month-length drift.
  while (k > 0 && occurrenceAt(startMs, rule, k) > afterMs) k -= 1;
  while (occurrenceAt(startMs, rule, k) <= afterMs) k += 1;
  return occurrenceAt(startMs, rule, k);
}

export const WEEKDAY_NAMES = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
export const MONTH_NAMES = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
];

const ordinal = (day: number) => {
  const tens = day % 100;
  if (tens >= 11 && tens <= 13) return `${day}th`;
  return `${day}${["th", "st", "nd", "rd"][day % 10] ?? "th"}`;
};

const dayLabel = (monthDay: number | null) =>
  monthDay === END_OF_MONTH || monthDay === null ? "the last day" : `the ${ordinal(monthDay)}`;

export function describeRule(rule: RecurrenceRule): string {
  const n = Math.max(1, rule.interval);
  const every = (unit: string) => (n === 1 ? `Every ${unit}` : `Every ${n} ${unit}s`);
  switch (rule.cycle) {
    case "daily":
      return n === 1 ? "Daily" : `Every ${n} days`;
    case "weekly":
      return `${n === 1 ? "Weekly" : every("week")} on ${WEEKDAY_NAMES[rule.weekday ?? 0]}`;
    case "monthly":
      return `${n === 1 ? "Monthly" : every("month")} on ${dayLabel(rule.monthDay)}`;
    case "yearly": {
      const month = MONTH_NAMES[(rule.month ?? 1) - 1];
      const when = rule.monthDay === END_OF_MONTH || rule.monthDay === null ? `the last day of ${month}` : `${month} ${rule.monthDay}`;
      return `${n === 1 ? "Yearly" : every("year")} on ${when}`;
    }
  }
}
