import { useLocalSearchParams } from "expo-router";

import { ManualRateCard } from "@/features/exchangeRates/components/ManualRateCard";

export default function ExchangeRateRoute() {
  const { currency } = useLocalSearchParams<{ currency: string }>();
  return <ManualRateCard currency={String(currency ?? "USD")} />;
}

export { ScreenErrorBoundary as ErrorBoundary } from "@/shared/components/ErrorFallback";
