import { useLocalSearchParams } from "expo-router";

import { useAccountOptions } from "@/features/accounts/hooks/useAccounts";
import { useCategoryOptions } from "@/features/categories/hooks/useCategories";
import { TransactionForm } from "@/features/transactions/components/TransactionForm";
import { useTransactionFormValues } from "@/features/transactions/hooks/useTransactions";
import { EmptyState } from "@/shared/components/controls";
import { Screen } from "@/shared/components/Screen";

export default function TransactionRoute() {
  // `accountId`: the home-screen widget's + Expense (remoney://transaction?accountId=N).
  const { id, accountId } = useLocalSearchParams<{ id?: string; accountId?: string }>();
  const transactionId = id ? Number(id) : null;
  const preferredAccountId = accountId && Number.isSafeInteger(Number(accountId)) ? Number(accountId) : null;
  const values = useTransactionFormValues(transactionId);
  const accounts = useAccountOptions();
  const income = useCategoryOptions("income");
  const expense = useCategoryOptions("expense");
  if (transactionId !== null && !values.data) {
    return (
      <Screen>
        <EmptyState title="This record can't be edited here" message="It may have been deleted, or it belongs to a debt, credit or savings goal." />
      </Screen>
    );
  }
  return (
    <TransactionForm
      key={transactionId ?? "new"}
      id={transactionId}
      initial={values.data ?? null}
      accounts={accounts.data ?? []}
      incomeCategories={income.data ?? []}
      expenseCategories={expense.data ?? []}
      preferredAccountId={preferredAccountId}
    />
  );
}

export { ScreenErrorBoundary as ErrorBoundary } from "@/shared/components/ErrorFallback";
