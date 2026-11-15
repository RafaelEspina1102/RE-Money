import { AnalysisScreen } from "@/features/analysis/components/AnalysisScreen";
import { PeriodSummaryHeader } from "@/features/transactions/components/PeriodSummaryHeader";
import { AppHeader } from "@/shared/components/AppHeader";
import { Screen } from "@/shared/components/Screen";

export default function AnalysisRoute() {
  return (
    <Screen>
      <AppHeader />
      <AnalysisScreen header={<PeriodSummaryHeader />} />
    </Screen>
  );
}

export { ScreenErrorBoundary as ErrorBoundary } from "@/shared/components/ErrorFallback";
