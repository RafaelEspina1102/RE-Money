import { router } from "expo-router";
import { type ReactNode, useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";

import { usePeriod } from "@/providers/PeriodProvider";
import { IconBadge } from "@/shared/components/AppIcon";
import { Card, EmptyState, Muted, SectionHeader } from "@/shared/components/controls";
import { MoneyText } from "@/shared/components/MoneyText";
import { SelectField } from "@/shared/components/Pickers";
import { font, spacing, useAppTheme } from "@/shared/theme/theme";

import { useCashFlow, useCategoryBreakdown, useMonthlyTrend } from "../hooks/useAnalysis";
import type { AnalysisMode } from "../services/analysisService";
import { DonutChart } from "./DonutChart";
import { TrendBars } from "./TrendBars";

const MODES = [
  { value: "expense" as const, label: "Expense overview" },
  { value: "income" as const, label: "Income overview" },
  { value: "cashflow" as const, label: "Cash flow" },
];

function Breakdown({ kind }: { kind: "expense" | "income" }) {
  const { period } = usePeriod();
  const { colors } = useAppTheme();
  const { data } = useCategoryBreakdown(period, kind);
  if (!data || data.slices.length === 0) {
    return <EmptyState title={`No ${kind} this month`} message="Recorded amounts will appear here by category." />;
  }
  return (
    <>
      <View style={styles.chart}>
        <DonutChart
          caption={kind === "expense" ? "Expenses" : "Income"}
          total={data.totalMinor}
          slices={data.slices.map((slice) => ({
            key: slice.categoryId,
            value: slice.amountMinor,
            color: slice.color,
            label: slice.name,
            percent: slice.percent,
          }))}
        />
      </View>
      <SectionHeader title="By category" right={<Muted>Tap for its trend</Muted>} />
      {data.slices.map((slice) => (
        <Pressable
          key={slice.categoryId}
          accessibilityRole="button"
          accessibilityHint="Opens this category's overview"
          onPress={() => router.push({ pathname: "/category-overview", params: { id: String(slice.categoryId) } })}
          style={({ pressed }) => [styles.row, { backgroundColor: pressed ? colors.surfaceAlt : colors.surface }]}
        >
          <IconBadge name={slice.icon} color={slice.color} size={36} />
          <Text numberOfLines={1} style={[styles.name, { color: colors.text }]}>
            {slice.name}
          </Text>
          <Text style={[styles.percent, { color: colors.textMuted }]}>{slice.percent}%</Text>
          <MoneyText minor={slice.amountMinor} tone={kind} style={styles.amount} />
        </Pressable>
      ))}
    </>
  );
}

function CashFlow() {
  const { period } = usePeriod();
  const { colors } = useAppTheme();
  const { data } = useCashFlow(period);
  if (!data) return null;
  const lines = (title: string, items: typeof data.inflows, tone: "income" | "expense") => (
    <>
      <SectionHeader title={title} />
      {items.length === 0 ? (
        <Muted style={styles.indent}>Nothing this month.</Muted>
      ) : (
        items.map((line) => (
          <View key={line.type} style={[styles.row, { backgroundColor: colors.surface }]}>
            <Text style={[styles.name, { color: colors.text }]}>{line.label}</Text>
            <Text style={[styles.percent, { color: colors.textMuted }]}>{line.count}×</Text>
            <MoneyText minor={line.amountMinor} tone={tone} style={styles.amount} />
          </View>
        ))
      )}
    </>
  );
  return (
    <>
      <Card style={styles.card}>
        <View style={styles.flowRow}>
          <Text style={{ color: colors.textMuted }}>Money in</Text>
          <MoneyText minor={data.inflowMinor} tone="income" style={styles.amount} />
        </View>
        <View style={styles.flowRow}>
          <Text style={{ color: colors.textMuted }}>Money out</Text>
          <MoneyText minor={data.outflowMinor} tone="expense" style={styles.amount} />
        </View>
        <View style={[styles.flowRow, styles.flowTotal, { borderColor: colors.border }]}>
          <Text style={{ color: colors.text, fontWeight: "700" }}>Net cash movement</Text>
          <MoneyText minor={data.netMinor} tone="auto" sign="always" style={styles.amount} />
        </View>
        <Muted>
          Cash flow counts every movement in your accounts. Borrowing is not income, repaying is not an expense, and
          savings deposits only move your own money, so they are kept out of the Income and Expense overviews. Only what
          you pay or receive beyond a debt&apos;s amount counts as an expense or income.
        </Muted>
      </Card>
      {lines("Money in", data.inflows, "income")}
      {lines("Money out", data.outflows, "expense")}
      {data.transfers.count > 0 ? (
        <Muted style={styles.indent}>
          Transfers between your accounts: {data.transfers.count} (internal, not counted above).
        </Muted>
      ) : null}
    </>
  );
}

function Trend() {
  const { period } = usePeriod();
  const { data } = useMonthlyTrend(period);
  if (!data) return null;
  return (
    <>
      <SectionHeader title="Last 6 months" />
      <Card style={styles.card}>
        <TrendBars points={data} />
      </Card>
    </>
  );
}

export function AnalysisScreen({ header }: { header: ReactNode }) {
  const [mode, setMode] = useState<AnalysisMode>("expense");
  return (
    <ScrollView contentContainerStyle={styles.list} stickyHeaderIndices={[0]}>
      <View>{header}</View>
      <View style={styles.selector}>
        <SelectField label="View" value={mode} options={MODES} onChange={(value) => value && setMode(value)} />
      </View>
      {mode === "cashflow" ? <CashFlow /> : <Breakdown kind={mode} />}
      <Trend />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  list: { paddingBottom: 140 },
  selector: { padding: spacing.lg, paddingBottom: 0 },
  chart: { paddingVertical: spacing.lg },
  row: { flexDirection: "row", alignItems: "center", gap: spacing.md, paddingHorizontal: spacing.lg, minHeight: 52 },
  name: { flex: 1, fontSize: font.body, fontWeight: "600" },
  percent: { fontSize: font.small, fontWeight: "700", minWidth: 36, textAlign: "right" },
  amount: { fontSize: font.body, fontWeight: "700" },
  card: { marginHorizontal: spacing.lg, gap: spacing.sm },
  flowRow: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  flowTotal: { borderTopWidth: StyleSheet.hairlineWidth, paddingTop: spacing.sm },
  indent: { paddingHorizontal: spacing.lg },
});
