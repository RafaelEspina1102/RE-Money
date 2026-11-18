import { useLocalSearchParams } from "expo-router";

import { useAccountOptions } from "@/features/accounts/hooks/useAccounts";
import { useCategoryOptions } from "@/features/categories/hooks/useCategories";
import { CreditFormCard } from "@/features/credits/components/CreditFormCard";
import { useCreditForm } from "@/features/credits/hooks/useCredits";

export default function CreditRoute() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const creditId = id ? Number(id) : null;
  const { data } = useCreditForm(creditId);
  const credit = useAccountOptions("credit");
  const cash = useAccountOptions("cash");
  const categories = useCategoryOptions("expense");
  if (creditId !== null && !data) return null;
  // Wait for the pickers' data so the form starts on the right accounts.
  if (creditId === null && (!credit.data || !cash.data)) return null;
  return (
    <CreditFormCard
      key={creditId ?? "new"}
      initial={data ?? null}
      creditAccounts={credit.data ?? []}
      cashAccounts={cash.data ?? []}
      categories={categories.data ?? []}
    />
  );
}

export { ScreenErrorBoundary as ErrorBoundary } from "@/shared/components/ErrorFallback";
