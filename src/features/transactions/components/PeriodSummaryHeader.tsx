import type { ReactNode } from "react";
import { StyleSheet, Text, View } from "react-native";

import { usePeriod } from "@/providers/PeriodProvider";
import { MonthSwitcher } from "@/shared/components/MonthSwitcher";
import { SummaryStats } from "@/shared/components/SummaryStats";
import { font, spacing, useAppTheme } from "@/shared/theme/theme";

import { usePeriodSummary } from "../hooks/useTransactions";
import { type RecordFilter, type RecordSearch, SEARCH_LIMIT } from "../services/recordsService";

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

/**
 * Records while searching: replaces the month switcher and month totals with the
 * results' count and totals (any month). Totals cover the records listed.
 */
export function SearchSummaryHeader({ result, children }: { result: RecordSearch | undefined; children?: ReactNode }) {
  const { colors } = useAppTheme();
  const count = result?.count ?? 0;
  return (
    <View style={{ backgroundColor: colors.surface, borderBottomWidth: 1, borderColor: colors.border }}>
      <Text accessibilityRole="header" accessibilityLiveRegion="polite" style={[styles.title, { color: colors.text }]}>
        {count === 0 ? "No records found" : count === 1 ? "1 record found" : `${count} records found`}
      </Text>
      <SummaryStats
        stats={[
          { label: "Expense", minor: result?.expenseMinor ?? 0, tone: "expense" },
          { label: "Income", minor: result?.incomeMinor ?? 0, tone: "income" },
        ]}
      />
      {result?.truncated ? (
        <Text style={[styles.note, { color: colors.warning }]}>
          Showing the newest {SEARCH_LIMIT}. Add more words or a filter.
        </Text>
      ) : null}
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  title: { fontSize: font.title, fontWeight: "700", textAlign: "center", paddingTop: spacing.md, paddingBottom: spacing.xs },
  note: { fontSize: font.small, fontWeight: "600", textAlign: "center", paddingHorizontal: spacing.lg, paddingBottom: spacing.sm },
});
