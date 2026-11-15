import { validationError } from "./errors";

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
