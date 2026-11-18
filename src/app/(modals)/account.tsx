import { useLocalSearchParams } from "expo-router";

import { AccountFormCard } from "@/features/accounts/components/AccountFormCard";
import { useAccountForm } from "@/features/accounts/hooks/useAccounts";

export default function AccountRoute() {
  const { id, kind } = useLocalSearchParams<{ id?: string; kind?: string }>();
  const accountId = id ? Number(id) : null;
  const { data } = useAccountForm(accountId);
  if (accountId !== null && !data) return null;
  return <AccountFormCard key={accountId ?? "new"} initial={data ?? null} initialKind={kind === "credit" ? "credit" : "cash"} />;
}

export { ScreenErrorBoundary as ErrorBoundary } from "@/shared/components/ErrorFallback";
