import { addMonthsToLocalDate } from "./dates";

/**
 * Installment plans (owner decision 2026-12-11) for card credits and debts.
 * Pure functions: the plan is stored as a count, a total and the first due date;
 * the schedule, progress and interest shares are always derived from it.
 */

export const MIN_INSTALLMENTS = 2;
export const MAX_INSTALLMENTS = 120;

export interface Installment {
  /** 0-based. */
  index: number;
  amountMinor: number;
  dueDate: string;
  /** Total of this and every earlier installment. */
  cumulativeMinor: number;
}

/**
 * Splits `totalMinor` into `count` monthly installments. Each is `floor(total / count)`;
 * the leftover goes to the first one. Due dates count from the first date, so a 31st
 * stays the 31st where the month has one.
 */
export function installmentSchedule(totalMinor: number, count: number, firstDue: string): Installment[] {
  const base = Math.floor(totalMinor / count);
  const leftover = totalMinor - base * count;
  let cumulativeMinor = 0;
  return Array.from({ length: count }, (_, index) => {
    const amountMinor = base + (index === 0 ? leftover : 0);
    cumulativeMinor += amountMinor;
    return { index, amountMinor, dueDate: addMonthsToLocalDate(firstDue, index), cumulativeMinor };
  });
}

export interface InstallmentProgress {
  count: number;
  totalMinor: number;
  /** Installments fully paid. */
  paidCount: number;
  /** The first installment not fully paid, or null when everything is paid. */
  next: { index: number; dueDate: string; amountMinor: number; dueMinor: number } | null;
  finalDate: string;
  schedule: Installment[];
}

/** Where `paidMinor` (all payments so far, oldest first) has got to in the schedule. */
export function installmentProgress(schedule: Installment[], paidMinor: number): InstallmentProgress {
  const nextItem = schedule.find((item) => item.cumulativeMinor > paidMinor) ?? null;
  const last = schedule[schedule.length - 1];
  return {
    count: schedule.length,
    totalMinor: last?.cumulativeMinor ?? 0,
    paidCount: nextItem ? nextItem.index : schedule.length,
    next: nextItem
      ? {
          index: nextItem.index,
          dueDate: nextItem.dueDate,
          amountMinor: nextItem.amountMinor,
          dueMinor: nextItem.cumulativeMinor - paidMinor,
        }
      : null,
    finalDate: last?.dueDate ?? "",
    schedule,
  };
}

/**
 * Interest (or extra) contained in everything paid up to `cumulativeMinor`:
 * the interest `total − principal` is spread evenly over the total, and anything
 * paid beyond the total is extra too. With no plan (`total = principal`) this is
 * just "what was paid beyond the principal", the debt-extra rule of 2026-12-03.
 * BigInt keeps `paid × interest` exact for large amounts.
 */
function interestUpTo(cumulativeMinor: number, principalMinor: number, totalMinor: number): number {
  const total = Math.max(totalMinor, principalMinor);
  if (total <= 0 || cumulativeMinor <= 0) return Math.max(cumulativeMinor - total, 0);
  const capped = BigInt(Math.min(cumulativeMinor, total));
  const spread = Number((capped * BigInt(total - principalMinor)) / BigInt(total));
  return spread + Math.max(cumulativeMinor - total, 0);
}

/**
 * The interest/extra part of one payment, given what was paid before it (payments are
 * taken oldest first). Must match `extrasSql` in `ledgerRepository.ts`.
 */
export function interestShare(
  paidBeforeMinor: number,
  amountMinor: number,
  principalMinor: number,
  totalMinor: number,
): number {
  return (
    interestUpTo(paidBeforeMinor + amountMinor, principalMinor, totalMinor) -
    interestUpTo(paidBeforeMinor, principalMinor, totalMinor)
  );
}

export interface PlanView extends InstallmentProgress {
  /** Total to pay minus the amount (0 for a 0% plan). */
  interestMinor: number;
}

/**
 * The plan of a debt or credit row, or null when it has none. `amountMinor` is the
 * principal / price, `firstDue` the row's `due_date`, `paidMinor` all its payments.
 */
export function planOf(
  row: { installmentCount: number | null; totalMinor: number | null; dueDate: string | null },
  amountMinor: number,
  paidMinor: number,
): PlanView | null {
  if (row.installmentCount === null || row.dueDate === null) return null;
  const totalMinor = Math.max(row.totalMinor ?? amountMinor, amountMinor);
  const progress = installmentProgress(installmentSchedule(totalMinor, row.installmentCount, row.dueDate), paidMinor);
  return { ...progress, interestMinor: totalMinor - amountMinor };
}

/** What a debt or credit asks to be paid in all: its plan's total, or just the amount. */
export function totalToPay(row: { installmentCount: number | null; totalMinor: number | null }, amountMinor: number): number {
  return row.installmentCount === null ? amountMinor : Math.max(row.totalMinor ?? amountMinor, amountMinor);
}
