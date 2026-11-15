import { useLocalSearchParams } from "expo-router";

import { CategoryOverviewCard } from "@/features/analysis/components/CategoryOverviewCard";

export default function CategoryOverviewRoute() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return <CategoryOverviewCard id={Number(id)} />;
}

export { ScreenErrorBoundary as ErrorBoundary } from "@/shared/components/ErrorFallback";
