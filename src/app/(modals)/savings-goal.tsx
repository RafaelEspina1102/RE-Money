import { useLocalSearchParams } from "expo-router";

import { useAccountOptions } from "@/features/accounts/hooks/useAccounts";
import { SavingsGoalFormCard } from "@/features/savings/components/SavingsGoalFormCard";
import { useSavingsGoalForm } from "@/features/savings/hooks/useSavings";

export default function SavingsGoalRoute() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const goalId = id ? Number(id) : null;
  const { data } = useSavingsGoalForm(goalId);
  const accounts = useAccountOptions("cash");
  if (goalId !== null && !data) return null;
  return <SavingsGoalFormCard key={goalId ?? "new"} initial={data ?? null} accounts={accounts.data ?? []} />;
}

export { ScreenErrorBoundary as ErrorBoundary } from "@/shared/components/ErrorFallback";
