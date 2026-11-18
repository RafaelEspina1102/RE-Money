import { parseLocalDate } from "./dates";

/** Whole days from `today` to `date` (both `YYYY-MM-DD`); negative when the date has passed. */
export function daysUntil(date: string, today: string): number {
  // Round: a DST change makes one local day 23 or 25 hours long.
  return Math.round((parseLocalDate(date).getTime() - parseLocalDate(today).getTime()) / 86_400_000);
}

export interface DueStatus {
  daysLeft: number;
  overdue: boolean;
  /** Overdue, or within the reminder window (days left ≤ reminder days). */
  attention: boolean;
  /** "Due today", "Due in 3 days", "Overdue by 2 days", ... */
  label: string;
}

/**
 * Deadline status for an open debt, credit or goal. `remindDays` null = reminders
 * off for that kind (then only overdue needs attention).
 */
export function dueStatus(dueDate: string | null, remindDays: number | null, today: string): DueStatus | null {
  if (!dueDate) return null;
  const daysLeft = daysUntil(dueDate, today);
  const overdue = daysLeft < 0;
  return {
    daysLeft,
    overdue,
    attention: overdue || (remindDays !== null && daysLeft <= remindDays),
    label: dueLabel(daysLeft, "Due"),
  };
}

/** "Due today", "Due tomorrow", "Due in 3 days", "Overdue by 1 day". */
export function dueLabel(daysLeft: number, word: string): string {
  if (daysLeft < 0) return `Overdue by ${-daysLeft} ${-daysLeft === 1 ? "day" : "days"}`;
  if (daysLeft === 0) return `${word} today`;
  if (daysLeft === 1) return `${word} tomorrow`;
  return `${word} in ${daysLeft} days`;
}
