import { useLocalSearchParams } from "expo-router";

import { RecordDetailCard } from "@/features/transactions/components/RecordDetailCard";

export default function RecordRoute() {
  const { id, part } = useLocalSearchParams<{ id: string; part?: string }>();
  return <RecordDetailCard id={Number(id)} part={part === "extra" ? "extra" : "main"} />;
}

export { ScreenErrorBoundary as ErrorBoundary } from "@/shared/components/ErrorFallback";
