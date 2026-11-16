export interface ObligationSortFields {
  settled: boolean;
  /** Deadline, `YYYY-MM-DD`, or null when none. */
  dueDate: string | null;
  outstandingMinor: number;
  name: string;
}

/**
 * Owner order for debts and credits (2026-11-16): open ones first; then the
 * nearest deadline (overdue first, no deadline last); then the lowest amount
 * left; then name.
 */
export function compareObligations(a: ObligationSortFields, b: ObligationSortFields): number {
  if (a.settled !== b.settled) return Number(a.settled) - Number(b.settled);
  if (a.dueDate !== b.dueDate) {
    if (a.dueDate === null) return 1;
    if (b.dueDate === null) return -1;
    return a.dueDate < b.dueDate ? -1 : 1;
  }
  if (a.outstandingMinor !== b.outstandingMinor) return a.outstandingMinor - b.outstandingMinor;
  return a.name.localeCompare(b.name);
}
