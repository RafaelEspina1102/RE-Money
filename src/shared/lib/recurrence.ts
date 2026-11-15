/**
 * Recurrence date maths (pure; no clock, no database). Occurrences keep the
 * start's local time of day. Monthly/yearly repeat on the start's day of month,
 * clamped to the month's last day (Jan 31 → Feb 28/29; Feb 29 → Feb 28).
 */

export type RecurrenceFrequency = "days" | "monthly" | "yearly";

export interface RecurrenceRule {
  frequency: RecurrenceFrequency;
  /** Required for `days`: repeat every N days (N ≥ 1). */
  intervalDays: number | null;
}

export const MAX_INTERVAL_DAYS = 3650;

const daysInMonth = (year: number, monthIndex: number) => new Date(year, monthIndex + 1, 0).getDate();

/** The nth occurrence (n = 0 is the start itself), as epoch ms. */
export function occurrenceAt(startMs: number, rule: RecurrenceRule, n: number): number {
  const start = new Date(startMs);
  const result = new Date(startMs);
  if (rule.frequency === "days") {
    // setDate keeps the local wall-clock time across DST changes.
    result.setDate(start.getDate() + n * (rule.intervalDays ?? 1));
    return result.getTime();
  }
  const monthsToAdd = rule.frequency === "monthly" ? n : n * 12;
  const totalMonth = start.getMonth() + monthsToAdd;
  const year = start.getFullYear() + Math.floor(totalMonth / 12);
  const month = ((totalMonth % 12) + 12) % 12;
  result.setFullYear(year, month, Math.min(start.getDate(), daysInMonth(year, month)));
  return result.getTime();
}

/**
 * First occurrence strictly after `afterMs`, or the start itself when nothing
 * has been created yet (`afterMs` null).
 */
export function nextOccurrenceAfter(startMs: number, rule: RecurrenceRule, afterMs: number | null): number {
  if (afterMs === null || afterMs < startMs) return startMs;
  let n: number;
  if (rule.frequency === "days") {
    const step = (rule.intervalDays ?? 1) * 86_400_000;
    // Estimate, then correct for DST drift.
    n = Math.max(0, Math.floor((afterMs - startMs) / step));
  } else {
    const start = new Date(startMs);
    const after = new Date(afterMs);
    const months = (after.getFullYear() - start.getFullYear()) * 12 + (after.getMonth() - start.getMonth());
    n = Math.max(0, rule.frequency === "monthly" ? months - 1 : Math.floor(months / 12) - 1);
  }
  while (n > 0 && occurrenceAt(startMs, rule, n) > afterMs) n -= 1;
  while (occurrenceAt(startMs, rule, n) <= afterMs) n += 1;
  return occurrenceAt(startMs, rule, n);
}

export function describeRule(rule: RecurrenceRule): string {
  if (rule.frequency === "monthly") return "Monthly";
  if (rule.frequency === "yearly") return "Yearly";
  const n = rule.intervalDays ?? 1;
  return n === 1 ? "Every day" : `Every ${n} days`;
}
