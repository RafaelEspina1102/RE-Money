import { validationError } from "./errors";
import { MAX_INSTALLMENTS, MIN_INSTALLMENTS } from "./installments";

export const MAX_NAME_LENGTH = 60;
export const MAX_NOTE_LENGTH = 500;

export function requireName(value: string, label = "Name"): string {
  const name = value.trim();
  if (!name) throw validationError(`${label} is required.`, "name");
  if (name.length > MAX_NAME_LENGTH) {
    throw validationError(`${label} must be at most ${MAX_NAME_LENGTH} characters.`, "name");
  }
  return name;
}

export function cleanNote(value: string | null | undefined): string | null {
  const note = (value ?? "").trim();
  if (!note) return null;
  if (note.length > MAX_NOTE_LENGTH) {
    throw validationError(`Note must be at most ${MAX_NOTE_LENGTH} characters.`, "note");
  }
  return note;
}

export function requirePositiveAmount(minor: number | null | undefined, label = "Amount"): number {
  if (minor === null || minor === undefined || !Number.isSafeInteger(minor) || minor <= 0) {
    throw validationError(`${label} must be greater than zero.`, "amount");
  }
  return minor;
}

export function requireNonNegativeAmount(minor: number, label = "Amount"): number {
  if (!Number.isSafeInteger(minor) || minor < 0) {
    throw validationError(`${label} cannot be negative.`, "amount");
  }
  return minor;
}

const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

export function optionalLocalDate(value: string | null | undefined): string | null {
  if (!value) return null;
  if (!DATE_PATTERN.test(value)) throw validationError("Date is not valid.", "date");
  return value;
}

/** Installment plan as entered in a form; null = no plan. */
export interface PlanInput {
  count: number | null;
  /** Total to pay; null = the amount (0%). */
  totalMinor: number | null;
}

/**
 * Validates an installment plan (owner decision 2026-12-11) against the amount and the
 * first due date (the row's `due_date`). Stores the total only when it is above the amount.
 */
export function cleanPlan(
  plan: PlanInput | null | undefined,
  amountMinor: number,
  firstDue: string | null,
): { installmentCount: number | null; totalMinor: number | null } {
  if (!plan) return { installmentCount: null, totalMinor: null };
  const count = plan.count;
  if (count === null || !Number.isInteger(count) || count < MIN_INSTALLMENTS || count > MAX_INSTALLMENTS) {
    throw validationError(`Enter ${MIN_INSTALLMENTS} to ${MAX_INSTALLMENTS} installments.`, "installments");
  }
  if (!firstDue) throw validationError("Choose when the first installment is due.", "dueDate");
  const total = plan.totalMinor ?? amountMinor;
  if (!Number.isSafeInteger(total) || total < amountMinor) {
    throw validationError("The total to pay can't be less than the amount.", "total");
  }
  return { installmentCount: count, totalMinor: total > amountMinor ? total : null };
}
