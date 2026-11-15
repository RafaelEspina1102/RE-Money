import { useLocalSearchParams } from "expo-router";

import { SavingsDetailCard } from "@/features/savings/components/SavingsDetailCard";

export default function SavingsDetailRoute() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return <SavingsDetailCard id={Number(id)} />;
}

export { ScreenErrorBoundary as ErrorBoundary } from "@/shared/components/ErrorFallback";
