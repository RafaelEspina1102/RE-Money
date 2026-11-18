import { and, asc, eq, isNull, ne, sql } from "drizzle-orm";

import type { DbExecutor } from "@/db/client";
import { accounts } from "@/db/schema";

export type AccountRow = typeof accounts.$inferSelect;

export function listAccounts(ex: DbExecutor): AccountRow[] {
  return ex
    .select()
    .from(accounts)
    .orderBy(asc(accounts.sortOrder), asc(sql`lower(${accounts.name})`))
    .all();
}

export function findAccount(ex: DbExecutor, id: number): AccountRow | undefined {
  return ex.select().from(accounts).where(eq(accounts.id, id)).get();
}

export function isActiveAccountNameTaken(ex: DbExecutor, name: string, excludeId?: number): boolean {
  const conditions = [isNull(accounts.archivedAt), sql`lower(${accounts.name}) = lower(${name})`];
  if (excludeId !== undefined) conditions.push(ne(accounts.id, excludeId));
  return ex.select({ id: accounts.id }).from(accounts).where(and(...conditions)).get() !== undefined;
}

export function insertAccount(
  ex: DbExecutor,
  values: Pick<AccountRow, "name" | "icon" | "color" | "openingBalanceMinor" | "openedOn" | "kind">,
): number {
  const now = Date.now();
  const next = ex
    .select({ next: sql<number>`COALESCE(MAX(${accounts.sortOrder}), 0) + 1` })
    .from(accounts)
    .get();
  return ex
    .insert(accounts)
    .values({ ...values, sortOrder: Number(next?.next ?? 1), createdAt: now, updatedAt: now })
    .returning({ id: accounts.id })
    .get().id;
}

export function updateAccountRow(
  ex: DbExecutor,
  id: number,
  values: Partial<Pick<AccountRow, "name" | "icon" | "color" | "openingBalanceMinor" | "archivedAt">>,
): void {
  ex.update(accounts)
    .set({ ...values, updatedAt: Date.now() })
    .where(eq(accounts.id, id))
    .run();
}

export function deleteAccountRow(ex: DbExecutor, id: number): void {
  ex.delete(accounts).where(eq(accounts.id, id)).run();
}

export function setAccountSortOrder(ex: DbExecutor, id: number, sortOrder: number): void {
  ex.update(accounts).set({ sortOrder, updatedAt: Date.now() }).where(eq(accounts.id, id)).run();
}
