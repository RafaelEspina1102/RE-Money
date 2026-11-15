import { useLocalSearchParams } from "expo-router";

import { RecordDetailCard } from "@/features/transactions/components/RecordDetailCard";

export default function RecordRoute() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return <RecordDetailCard id={Number(id)} />;
}

export { ScreenErrorBoundary as ErrorBoundary } from "@/shared/components/ErrorFallback";
