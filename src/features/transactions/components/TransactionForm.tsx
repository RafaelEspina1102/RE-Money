import { useState } from "react";

import { EntryForm, type CategoryChoice } from "@/shared/components/EntryForm";
import type { AccountChoice } from "@/shared/components/MovementForm";
import { newIdempotencyKey } from "@/shared/lib/ids";

import { useCreateTransaction, useUpdateTransaction } from "../hooks/useTransactions";
import type { TransactionFormValues } from "../services/transactionService";

export interface TransactionFormProps {
  id: number | null;
  initial: TransactionFormValues | null;
  accounts: AccountChoice[];
  incomeCategories: CategoryChoice[];
  expenseCategories: CategoryChoice[];
  /** New record: start on this account (from the home-screen widget's + Expense). */
  preferredAccountId?: number | null;
}

/** The + screen: a one-off income, expense or transfer. */
export function TransactionForm({
  id,
  initial,
  accounts,
  incomeCategories,
  expenseCategories,
  preferredAccountId = null,
}: TransactionFormProps) {
  const create = useCreateTransaction();
  const update = useUpdateTransaction();
  const [idempotencyKey] = useState(newIdempotencyKey);
  return (
    <EntryForm
      initial={initial}
      accounts={accounts}
      incomeCategories={incomeCategories}
      expenseCategories={expenseCategories}
      typeLocked={id !== null}
      allowInstallments={id === null}
      allowSplits
      preferredAccountId={id === null ? preferredAccountId : null}
      pending={create.pending || update.pending}
      error={create.error ?? update.error}
      onSubmit={async (values) =>
        (id === null ? await create.mutate(values, idempotencyKey) : await update.mutate(id, values)).ok
      }
    />
  );
}
