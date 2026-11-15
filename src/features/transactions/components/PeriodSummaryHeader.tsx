import { View } from "react-native";

import { usePeriod } from "@/providers/PeriodProvider";
import { MonthSwitcher } from "@/shared/components/MonthSwitcher";
import { SummaryStats } from "@/shared/components/SummaryStats";
import { useAppTheme } from "@/shared/theme/theme";

import { usePeriodSummary } from "../hooks/useTransactions";

/** Shared Records/Analysis header: month switcher + Expense, Income, Total balance. */
export function PeriodSummaryHeader() {
  const { period } = usePeriod();
  const { data } = usePeriodSummary(period);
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
    </View>
  );
}
