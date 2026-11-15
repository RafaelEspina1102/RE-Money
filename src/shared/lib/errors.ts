/**
 * Typed application errors (architecture §14). Services throw these; hooks turn
 * them into user-facing messages. Raw SQLite messages are never shown.
 */

export type AppErrorCode =
  | "VALIDATION"
  | "NOT_FOUND"
  | "CONFLICT"
  | "INVALID_STATE"
  | "FOREIGN_KEY"
  | "STORAGE"
  | "UNKNOWN";

export class AppError extends Error {
  readonly code: AppErrorCode;
  readonly field?: string;

  constructor(code: AppErrorCode, message: string, field?: string, options?: { cause?: unknown }) {
    super(message, options);
    this.name = "AppError";
    this.code = code;
    this.field = field;
  }
}

export const validationError = (message: string, field?: string) =>
  new AppError("VALIDATION", message, field);
export const notFoundError = (what: string) =>
  new AppError("NOT_FOUND", `This ${what} no longer exists. Refresh the screen.`);
export const invalidStateError = (message: string) => new AppError("INVALID_STATE", message);

/** Maps a thrown SQLite error to a typed AppError. Used by repositories/services. */
export function translateDatabaseError(error: unknown): AppError {
  if (error instanceof AppError) return error;
  const message = error instanceof Error ? error.message : String(error);
  if (/UNIQUE constraint failed.*idempotency/i.test(message)) {
    return new AppError("CONFLICT", "This was already saved.", undefined, { cause: error });
  }
  if (/UNIQUE constraint failed/i.test(message)) {
    return new AppError("CONFLICT", "An item with this name already exists.", undefined, {
      cause: error,
    });
  }
  if (/FOREIGN KEY constraint failed/i.test(message)) {
    return new AppError(
      "FOREIGN_KEY",
      "This item is used by existing records and cannot be deleted.",
      undefined,
      { cause: error },
    );
  }
  if (/CHECK constraint failed/i.test(message)) {
    return new AppError("VALIDATION", "The values entered are not valid.", undefined, {
      cause: error,
    });
  }
  if (/disk|I\/O|corrupt|readonly/i.test(message)) {
    return new AppError(
      "STORAGE",
      "The local database could not be written. Try again or restore a backup.",
      undefined,
      { cause: error },
    );
  }
  return new AppError("UNKNOWN", "Something went wrong. Please try again.", undefined, {
    cause: error,
  });
}

export function errorMessage(error: unknown): string {
  return translateDatabaseError(error).message;
}
