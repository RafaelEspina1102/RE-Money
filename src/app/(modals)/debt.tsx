import { useLocalSearchParams } from "expo-router";

import { useAccountOptions } from "@/features/accounts/hooks/useAccounts";
import { DebtFormCard } from "@/features/debts/components/DebtFormCard";
import { useDebtForm } from "@/features/debts/hooks/useDebts";

export default function DebtRoute() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const debtId = id ? Number(id) : null;
  const { data } = useDebtForm(debtId);
  const accounts = useAccountOptions("cash");
  if (debtId !== null && !data) return null;
  return <DebtFormCard key={debtId ?? "new"} initial={data ?? null} accounts={accounts.data ?? []} />;
}

export { ScreenErrorBoundary as ErrorBoundary } from "@/shared/components/ErrorFallback";
