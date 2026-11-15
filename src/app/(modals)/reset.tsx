import { useLocalSearchParams } from "expo-router";

import { ResetCard } from "@/features/settings/components/ResetCard";

export default function ResetRoute() {
  const { mode } = useLocalSearchParams<{ mode?: string }>();
  return <ResetCard mode={mode === "everything" ? "everything" : "records"} />;
}

export { ScreenErrorBoundary as ErrorBoundary } from "@/shared/components/ErrorFallback";
