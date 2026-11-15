import { useLocalSearchParams } from "expo-router";

import { CreditDetailCard } from "@/features/credits/components/CreditDetailCard";
import { DebtDetailCard } from "@/features/debts/components/DebtDetailCard";

export default function DebtDetailRoute() {
  const { id, kind } = useLocalSearchParams<{ id: string; kind: "debt" | "credit" }>();
  return kind === "credit" ? <CreditDetailCard id={Number(id)} /> : <DebtDetailCard id={Number(id)} />;
}

export { ScreenErrorBoundary as ErrorBoundary } from "@/shared/components/ErrorFallback";
