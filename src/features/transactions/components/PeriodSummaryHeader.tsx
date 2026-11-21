import type { ReactNode } from "react";
import { View } from "react-native";

import { usePeriod } from "@/providers/PeriodProvider";
import { MonthSwitcher } from "@/shared/components/MonthSwitcher";
import { SummaryStats } from "@/shared/components/SummaryStats";
import { useAppTheme } from "@/shared/theme/theme";

import { usePeriodSummary } from "../hooks/useTransactions";
import type { RecordFilter } from "../services/recordsService";

/**
 * Shared Records/Analysis header: month switcher + Expense, Income, Total balance.
 * Records passes its filter (the totals follow it) and the filter bar as `children`.
 */
export function PeriodSummaryHeader({ filter, children }: { filter?: RecordFilter; children?: ReactNode }) {
  const { period } = usePeriod();
  const { data } = usePeriodSummary(period, filter);
  const { colors } = useAppTheme();
  return (
    <View style={{ backgroundColor: colors.surface, borderBottomWidth: 1, borderColor: colors.border }}>
      <MonthSwitcher />
      <SummaryStats
        stats={[
          { label: "Expense", minor: data?.expenseMinor ?? 0, tone: "expense" },
          { label: "Income", minor: data?.incomeMinor ?? 0, tone: "income" },
          { label: "Total balance", minor: data?.totalBalanceMinor ?? 0, tone: "plain" },
        ]}
      />
      {children}
    </View>
  );
}
