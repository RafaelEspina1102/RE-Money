import { useLocalSearchParams } from "expo-router";

import { BudgetLimitCard } from "@/features/budgets/components/BudgetLimitCard";
import { useBudgetLimit } from "@/features/budgets/hooks/useBudgets";
import { useCategoryForm } from "@/features/categories/hooks/useCategories";
import { usePeriod } from "@/providers/PeriodProvider";

export default function BudgetLimitRoute() {
  const { categoryId } = useLocalSearchParams<{ categoryId: string }>();
  const id = Number(categoryId);
  const { period } = usePeriod();
  const category = useCategoryForm(id);
  const limit = useBudgetLimit(id, period);
  if (!category.data) return null;
  return (
    <BudgetLimitCard
      key={`${id}-${period}`}
      categoryId={id}
      categoryName={category.data.name}
      currentLimit={limit.data ?? null}
    />
  );
}

export { ScreenErrorBoundary as ErrorBoundary } from "@/shared/components/ErrorFallback";
