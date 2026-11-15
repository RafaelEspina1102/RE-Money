import { useLiveData } from "@/shared/hooks/useLiveData";
import { useMutation } from "@/shared/hooks/useMutation";

import {
  copyBudgets,
  getBudgetLimit,
  getBudgetOverview,
  getCopySources,
  removeBudget,
  setBudget,
  targetHasBudgets,
} from "../services/budgetService";

export const useBudgetOverview = (period: string) => useLiveData(() => getBudgetOverview(period), [period]);
export const useBudgetLimit = (categoryId: number, period: string) =>
  useLiveData(() => getBudgetLimit(categoryId, period), [categoryId, period]);
export const useCopySources = (period: string) =>
  useLiveData(() => ({ sources: getCopySources(period), targetHasBudgets: targetHasBudgets(period) }), [period]);

export const useSetBudget = () => useMutation(setBudget);
export const useRemoveBudget = () => useMutation(removeBudget);
export const useCopyBudgets = () => useMutation(copyBudgets);
