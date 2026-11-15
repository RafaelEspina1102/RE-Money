import { useLocalSearchParams } from "expo-router";

import { CategoryFormCard } from "@/features/categories/components/CategoryFormCard";
import { useCategoryForm } from "@/features/categories/hooks/useCategories";

export default function CategoryRoute() {
  const { id, kind } = useLocalSearchParams<{ id?: string; kind?: string }>();
  const categoryId = id ? Number(id) : null;
  const { data } = useCategoryForm(categoryId);
  if (categoryId !== null && !data) return null;
  return (
    <CategoryFormCard
      key={categoryId ?? "new"}
      initial={data ?? null}
      defaultKind={kind === "income" ? "income" : "expense"}
    />
  );
}

export { ScreenErrorBoundary as ErrorBoundary } from "@/shared/components/ErrorFallback";
