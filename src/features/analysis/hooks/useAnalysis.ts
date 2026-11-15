import type { CategoryKind } from "@/db/schema";
import { useLiveData } from "@/shared/hooks/useLiveData";

import {
  getCashFlow,
  getCategoryBreakdown,
  getCategoryOverview,
  getMonthlyTrend,
} from "../services/analysisService";

export const useCategoryBreakdown = (period: string, kind: CategoryKind) =>
  useLiveData(() => getCategoryBreakdown(period, kind), [period, kind]);
export const useCashFlow = (period: string) => useLiveData(() => getCashFlow(period), [period]);
export const useMonthlyTrend = (period: string) => useLiveData(() => getMonthlyTrend(period), [period]);
export const useCategoryOverview = (id: number, period: string) =>
  useLiveData(() => getCategoryOverview(id, period), [id, period]);
