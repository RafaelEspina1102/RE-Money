import { useLocalSearchParams } from "expo-router";

import { CreditFormCard } from "@/features/credits/components/CreditFormCard";
import { useCreditForm } from "@/features/credits/hooks/useCredits";

export default function CreditRoute() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const creditId = id ? Number(id) : null;
  const { data } = useCreditForm(creditId);
  if (creditId !== null && !data) return null;
  return <CreditFormCard key={creditId ?? "new"} initial={data ?? null} />;
}

export { ScreenErrorBoundary as ErrorBoundary } from "@/shared/components/ErrorFallback";
