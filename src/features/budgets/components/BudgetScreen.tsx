import { router } from "expo-router";
import { Copy } from "lucide-react-native";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";

import { usePeriod } from "@/providers/PeriodProvider";
import { IconBadge } from "@/shared/components/AppIcon";
import { Button, EmptyState, Muted, SectionHeader } from "@/shared/components/controls";
import { MoneyText } from "@/shared/components/MoneyText";
import { MonthSwitcher } from "@/shared/components/MonthSwitcher";
import { ProgressBar } from "@/shared/components/ProgressBar";
import { SummaryStats } from "@/shared/components/SummaryStats";
import { font, spacing, useAppTheme } from "@/shared/theme/theme";

import { useBudgetOverview } from "../hooks/useBudgets";
import type { BudgetLine } from "../services/budgetService";

const openLimit = (categoryId: number) =>
  router.push({ pathname: "/budget-limit", params: { categoryId: String(categoryId) } });

function BudgetRow({ line }: { line: BudgetLine }) {
  const { colors } = useAppTheme();
  const over = line.remainingMinor < 0;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityHint="Change or remove this budget"
      onPress={() => openLimit(line.categoryId)}
      style={({ pressed }) => [styles.budget, { backgroundColor: pressed ? colors.surfaceAlt : colors.surface }]}
    >
      <View style={styles.budgetTop}>
        <IconBadge name={line.icon} color={line.color} size={36} />
        <Text numberOfLines={1} style={[styles.name, { color: colors.text }]}>
          {line.name}
          {line.archived ? " (archived)" : ""}
        </Text>
        <View style={styles.right}>
          <Muted>Limit</Muted>
          <MoneyText minor={line.limitMinor} style={styles.amount} />
        </View>
      </View>
      <ProgressBar ratio={line.ratio} over={over} color={line.color} label={`${line.name} budget used`} />
      <View style={styles.budgetBottom}>
        <Text style={{ color: colors.textMuted, fontSize: font.small }}>
          Spent <MoneyText minor={line.spentMinor} style={styles.small} />
        </Text>
        <Text style={{ color: over ? colors.expense : colors.textMuted, fontSize: font.small, fontWeight: over ? "700" : "400" }}>
          {over ? "Over by " : "Remaining "}
          <MoneyText minor={Math.abs(line.remainingMinor)} tone={over ? "expense" : "plain"} sign="never" style={styles.small} />
        </Text>
      </View>
    </Pressable>
  );
}

export function BudgetScreen() {
  const { period } = usePeriod();
  const { colors } = useAppTheme();
  const { data } = useBudgetOverview(period);

  return (
    <ScrollView contentContainerStyle={styles.list} stickyHeaderIndices={[0]}>
      <View style={{ backgroundColor: colors.surface, borderBottomWidth: 1, borderColor: colors.border }}>
        <MonthSwitcher />
        <SummaryStats
          stats={[
            { label: "Total budget", minor: data?.totalBudgetMinor ?? 0, tone: "plain" },
            { label: "Total spent", minor: data?.totalSpentMinor ?? 0, tone: "expense" },
          ]}
        />
      </View>
      {!data?.hasExpenseCategories && !data?.budgeted.length ? (
        <EmptyState
          title="Add an expense category first"
          message="Budgets are set per expense category."
          action={<Button label="Add category" onPress={() => router.push({ pathname: "/category", params: { kind: "expense" } })} />}
        />
      ) : (
        <>
          <View style={styles.copy}>
            <Button
              label="Copy budget from another month"
              variant="secondary"
              icon={<Copy size={16} color={colors.text} />}
              onPress={() => router.push("/budget-copy")}
            />
          </View>
          <SectionHeader title={`Budgeted (${data?.budgeted.length ?? 0})`} />
          {data?.budgeted.length ? (
            data.budgeted.map((line) => <BudgetRow key={line.categoryId} line={line} />)
          ) : (
            <Muted style={styles.indent}>No budgets for this month yet. Tap a category below to set one.</Muted>
          )}
          <SectionHeader
            title={`Not budgeted (${data?.unbudgeted.length ?? 0})`}
            right={data && data.unbudgetedSpentMinor > 0 ? <MoneyText minor={data.unbudgetedSpentMinor} tone="expense" style={styles.small} /> : null}
          />
          {data?.unbudgeted.map((line) => (
            <Pressable
              key={line.categoryId}
              accessibilityRole="button"
              accessibilityHint="Set a budget for this category"
              onPress={() => openLimit(line.categoryId)}
              style={({ pressed }) => [styles.row, { backgroundColor: pressed ? colors.surfaceAlt : colors.surface }]}
            >
              <IconBadge name={line.icon} color={line.color} size={36} />
              <View style={{ flex: 1 }}>
                <Text numberOfLines={1} style={[styles.name, { color: colors.text }]}>
                  {line.name}
                </Text>
                {line.spentMinor > 0 ? (
                  <Text style={{ color: colors.textMuted, fontSize: font.small }}>
                    Spent <MoneyText minor={line.spentMinor} style={styles.small} />
                  </Text>
                ) : null}
              </View>
              <Text style={{ color: colors.primary, fontWeight: "700" }}>Set budget</Text>
            </Pressable>
          ))}
        </>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  list: { paddingBottom: 140 },
  copy: { paddingHorizontal: spacing.lg, paddingTop: spacing.lg },
  budget: { paddingHorizontal: spacing.lg, paddingVertical: spacing.md, gap: spacing.sm },
  budgetTop: { flexDirection: "row", alignItems: "center", gap: spacing.md },
  budgetBottom: { flexDirection: "row", justifyContent: "space-between" },
  right: { alignItems: "flex-end" },
  name: { flex: 1, fontSize: font.body, fontWeight: "600" },
  amount: { fontSize: font.body, fontWeight: "700" },
  small: { fontSize: font.small, fontWeight: "700" },
  row: { flexDirection: "row", alignItems: "center", gap: spacing.md, paddingHorizontal: spacing.lg, minHeight: 56 },
  indent: { paddingHorizontal: spacing.lg },
});
