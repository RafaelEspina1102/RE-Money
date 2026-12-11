import { router } from "expo-router";
import { type ReactNode, useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";

import { usePeriod } from "@/providers/PeriodProvider";
import { IconBadge } from "@/shared/components/AppIcon";
import { Card, EmptyState, Muted, SectionHeader, SegmentedControl } from "@/shared/components/controls";
import { MoneyText } from "@/shared/components/MoneyText";
import { SelectField } from "@/shared/components/Pickers";
import { useSettings } from "@/providers/SettingsProvider";
import { addMonths, formatShortMonth } from "@/shared/lib/dates";
import { font, spacing, useAppTheme } from "@/shared/theme/theme";

import { useCashFlow, useCategoryBreakdown, useMonthComparison, useMonthlyTrend } from "../hooks/useAnalysis";
import type { AnalysisMode } from "../services/analysisService";
import { DonutChart } from "./DonutChart";
import { TrendBars } from "./TrendBars";

const MODES = [
  { value: "expense" as const, label: "Expense overview" },
  { value: "income" as const, label: "Income overview" },
  { value: "cashflow" as const, label: "Cash flow" },
  { value: "compare" as const, label: "Compare months" },
];

/** "+12%", "−5%", or "—" when there is nothing to compare with. */
function percentChange(current: number, other: number): string {
  if (other === 0) return current === 0 ? "0%" : "—";
  const pct = Math.round(((current - other) / Math.abs(other)) * 100);
  return `${pct > 0 ? "+" : pct < 0 ? "−" : ""}${Math.abs(pct)}%`;
}

/**
 * Month-to-month comparison (owner request 2026-12-11): the header month against the
 * previous month or the same month last year, in total and by top-level category.
 * For expenses a rise is shown in red; for income and net a rise is green.
 */
function Compare() {
  const { period } = usePeriod();
  const { colors } = useAppTheme();
  const { currency } = useSettings();
  const [against, setAgainst] = useState<"previous" | "year">("previous");
  const [kind, setKind] = useState<"expense" | "income">("expense");
  const otherPeriod = addMonths(period, against === "previous" ? -1 : -12);
  const { data } = useMonthComparison(period, otherPeriod, kind);
  if (!data) return null;
  const currentLabel = formatShortMonth(period, currency.locale);
  const otherLabel = formatShortMonth(otherPeriod, currency.locale);
  // Good change → income colour, bad change → expense colour.
  const toneOf = (diff: number, riseIsGood: boolean) =>
    diff === 0 ? colors.textMuted : diff > 0 === riseIsGood ? colors.income : colors.expense;
  // Net can be negative, so it keeps its sign; income and expense totals don't need one.
  const totalRow = (label: string, current: number, other: number, riseIsGood: boolean, signed = false) => (
    <View style={styles.compareRow}>
      <Text style={[styles.compareName, { color: colors.text }]}>{label}</Text>
      <MoneyText minor={other} sign={signed ? "auto" : "never"} style={[styles.compareCell, { color: colors.textMuted }]} />
      <MoneyText minor={current} sign={signed ? "auto" : "never"} style={styles.compareCell} />
      <Text style={[styles.compareChange, { color: toneOf(current - other, riseIsGood) }]}>
        {percentChange(current, other)}
      </Text>
    </View>
  );
  const net = (p: { currentMinor: number; otherMinor: number }, q: { currentMinor: number; otherMinor: number }) => ({
    currentMinor: p.currentMinor - q.currentMinor,
    otherMinor: p.otherMinor - q.otherMinor,
  });
  const netTotals = net(data.income, data.expense);
  return (
    <>
      <View style={styles.selector}>
        <SegmentedControl<"previous" | "year">
          options={[
            { value: "previous", label: "Previous month" },
            { value: "year", label: "Same month last year" },
          ]}
          value={against}
          onChange={setAgainst}
        />
      </View>
      <Card style={styles.card}>
        <View style={styles.compareRow}>
          <Text style={[styles.compareName, { color: colors.textMuted }]} />
          <Text style={[styles.compareHead, { color: colors.textMuted }]}>{otherLabel}</Text>
          <Text style={[styles.compareHead, { color: colors.textMuted }]}>{currentLabel}</Text>
          <Text style={[styles.compareChange, { color: colors.textMuted }]}>Change</Text>
        </View>
        {totalRow("Income", data.income.currentMinor, data.income.otherMinor, true)}
        {totalRow("Expense", data.expense.currentMinor, data.expense.otherMinor, false)}
        {totalRow("Net", netTotals.currentMinor, netTotals.otherMinor, true, true)}
      </Card>
      <View style={styles.selector}>
        <SegmentedControl<"expense" | "income">
          options={[
            { value: "expense", label: "Expenses" },
            { value: "income", label: "Income" },
          ]}
          value={kind}
          onChange={setKind}
        />
      </View>
      <SectionHeader title="By category" right={<Muted>Biggest change first</Muted>} />
      {data.rows.length === 0 ? (
        <Muted style={styles.indent}>
          No {kind === "expense" ? "expenses" : "income"} in {otherLabel} or {currentLabel}.
        </Muted>
      ) : (
        data.rows.map((row) => (
          <Pressable
            key={row.categoryId}
            accessibilityRole="button"
            accessibilityHint="Opens this category's overview"
            onPress={() => router.push({ pathname: "/category-overview", params: { id: String(row.categoryId) } })}
            style={({ pressed }) => [styles.row, { backgroundColor: pressed ? colors.surfaceAlt : colors.surface }]}
          >
            <IconBadge name={row.icon} color={row.color} size={36} />
            <View style={{ flex: 1 }}>
              <Text numberOfLines={1} style={[styles.name, { color: colors.text }]}>
                {row.name}
              </Text>
              <Text style={{ color: colors.textMuted, fontSize: font.small }}>
                {otherLabel}: <MoneyText minor={row.otherMinor} sign="never" style={{ fontSize: font.small }} />
              </Text>
            </View>
            <View style={{ alignItems: "flex-end" }}>
              <MoneyText minor={row.currentMinor} tone={kind} sign="never" style={styles.amount} />
              {row.diffMinor === 0 ? (
                <Text style={{ color: colors.textMuted, fontSize: font.small }}>No change</Text>
              ) : (
                <Text style={{ color: toneOf(row.diffMinor, kind === "income"), fontSize: font.small, fontWeight: "700" }}>
                  <MoneyText
                    minor={row.diffMinor}
                    sign="always"
                    style={{ fontSize: font.small, fontWeight: "700", color: toneOf(row.diffMinor, kind === "income") }}
                  />{" "}
                  ({percentChange(row.currentMinor, row.otherMinor)})
                </Text>
              )}
            </View>
          </Pressable>
        ))
      )}
    </>
  );
}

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
      {mode === "cashflow" ? <CashFlow /> : mode === "compare" ? <Compare /> : <Breakdown kind={mode} />}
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
  compareRow: { flexDirection: "row", alignItems: "center", gap: spacing.sm },
  compareName: { flex: 1, fontSize: font.body, fontWeight: "600" },
  compareHead: { width: 92, textAlign: "right", fontSize: font.small, fontWeight: "700" },
  compareCell: { width: 92, textAlign: "right", fontSize: font.small, fontWeight: "700" },
  compareChange: { width: 52, textAlign: "right", fontSize: font.small, fontWeight: "700" },
});
