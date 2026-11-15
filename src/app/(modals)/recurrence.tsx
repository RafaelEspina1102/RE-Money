import { useLocalSearchParams } from "expo-router";

import { useAccountOptions } from "@/features/accounts/hooks/useAccounts";
import { useCategoryOptions } from "@/features/categories/hooks/useCategories";
import { RecurrenceForm } from "@/features/recurrences/components/RecurrenceForm";
import { useRecurrenceForm } from "@/features/recurrences/hooks/useRecurrences";

/** Add (`kind=transaction|transfer`) or edit (`id`) a recurrence. */
export default function RecurrenceRoute() {
  const { id, kind } = useLocalSearchParams<{ id?: string; kind?: string }>();
  const recurrenceId = id ? Number(id) : null;
  const form = useRecurrenceForm(recurrenceId);
  const accounts = useAccountOptions();
  const income = useCategoryOptions("income");
  const expense = useCategoryOptions("expense");
  if (recurrenceId !== null && !form.data) return null;
  return (
    <RecurrenceForm
      key={recurrenceId ?? kind ?? "new"}
      initial={form.data ?? null}
      kind={kind === "transfer" ? "transfer" : "transaction"}
      accounts={accounts.data ?? []}
      incomeCategories={income.data ?? []}
      expenseCategories={expense.data ?? []}
    />
  );
}

export { ScreenErrorBoundary as ErrorBoundary } from "@/shared/components/ErrorFallback";
