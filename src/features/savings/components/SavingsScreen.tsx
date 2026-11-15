import { router } from "expo-router";
import { Plus } from "lucide-react-native";
import { useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";

import { useSettings } from "@/providers/SettingsProvider";
import { IconBadge } from "@/shared/components/AppIcon";
import { Button, EmptyState, SegmentedControl } from "@/shared/components/controls";
import { MoneyText } from "@/shared/components/MoneyText";
import { ProgressBar } from "@/shared/components/ProgressBar";
import { SummaryStats } from "@/shared/components/SummaryStats";
import { formatLocalDate } from "@/shared/lib/dates";
import { font, spacing, useAppTheme } from "@/shared/theme/theme";

import { useSavingsList } from "../hooks/useSavings";
import type { GoalView } from "../services/savingsService";

const move = (mode: "deposit" | "withdraw" | "withdraw-all", id: number) =>
  router.push({ pathname: "/savings-transfer", params: { mode, id: String(id) } });

/** MoneyWallet-style goal card: target, current, needed, progress, Deposit/Withdraw. */
function GoalCard({ goal }: { goal: GoalView }) {
  const { colors } = useAppTheme();
  const { currency } = useSettings();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityHint="Opens the goal and its history"
      onPress={() => router.push({ pathname: "/savings-detail", params: { id: String(goal.id) } })}
      style={({ pressed }) => [styles.card, { backgroundColor: pressed ? colors.surfaceAlt : colors.surface, borderColor: colors.border }]}
    >
      <View style={styles.top}>
        <IconBadge name={goal.icon} color={goal.completed ? colors.income : colors.primary} />
        <View style={{ flex: 1 }}>
          <Text numberOfLines={1} style={[styles.name, { color: colors.text }]}>
            {goal.name}
          </Text>
          {goal.dueDate ? (
            <Text style={{ color: colors.textMuted, fontSize: font.small }}>
              Target date {formatLocalDate(goal.dueDate, currency.locale)}
            </Text>
          ) : null}
        </View>
        <View style={{ alignItems: "flex-end" }}>
          <Text style={{ color: colors.textMuted, fontSize: font.small }}>Goal</Text>
          <MoneyText minor={goal.targetMinor} style={styles.amount} />
        </View>
      </View>
      <ProgressBar ratio={goal.closed ? 1 : goal.ratio} color={goal.completed ? colors.income : colors.primary} label={`${goal.name} progress`} />
      <View style={styles.figures}>
        <View>
          <Text style={{ color: colors.textMuted, fontSize: font.small }}>Saved</Text>
          <MoneyText minor={goal.progressMinor} style={styles.small} />
        </View>
        <View style={{ alignItems: "flex-end" }}>
          <Text style={{ color: colors.textMuted, fontSize: font.small }}>{goal.closed ? "Status" : "Remaining"}</Text>
          {goal.closed ? (
            <Text style={[styles.small, { color: colors.income }]}>Closed</Text>
          ) : (
            <MoneyText minor={goal.remainingMinor} style={styles.small} />
          )}
        </View>
      </View>
      {goal.closed ? null : goal.reached ? (
        <View style={styles.actions}>
          <Button label="Withdraw" variant="secondary" onPress={() => move("withdraw", goal.id)} style={styles.flex} />
          <Button label="Withdraw everything" onPress={() => move("withdraw-all", goal.id)} style={styles.flex} />
        </View>
      ) : (
        <View style={styles.actions}>
          <Button
            label="Withdraw"
            variant="secondary"
            onPress={() => move("withdraw", goal.id)}
            disabled={goal.progressMinor <= 0}
            style={styles.flex}
          />
          <Button label="Deposit" onPress={() => move("deposit", goal.id)} style={styles.flex} />
        </View>
      )}
    </Pressable>
  );
}

export function SavingsScreen() {
  const { data } = useSavingsList();
  const [tab, setTab] = useState<"running" | "completed">("running");
  const goals = tab === "running" ? (data?.running ?? []) : (data?.completed ?? []);
  return (
    <ScrollView contentContainerStyle={styles.list}>
      <SummaryStats stats={[{ label: "Total saved", minor: data?.totalSavedMinor ?? 0, tone: "plain" }]} />
      <View style={styles.tabs}>
        <SegmentedControl
          options={[
            { value: "running", label: `Running (${data?.running.length ?? 0})` },
            { value: "completed", label: `Completed (${data?.completed.length ?? 0})` },
          ]}
          value={tab}
          onChange={setTab}
        />
      </View>
      {tab === "running" ? (
        <View style={styles.add}>
          <Button label="Add savings goal" icon={<Plus size={18} color="#FFFFFF" />} onPress={() => router.push("/savings-goal")} />
        </View>
      ) : null}
      {goals.length === 0 ? (
        <EmptyState
          title={tab === "running" ? "No running goals" : "No completed goals yet"}
          message={tab === "running" ? "Set a goal and deposit into it from any account." : "Goals move here when they reach their target."}
        />
      ) : (
        goals.map((goal) => <GoalCard key={goal.id} goal={goal} />)
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  list: { paddingBottom: spacing.xxl },
  tabs: { paddingHorizontal: spacing.lg, paddingTop: spacing.sm },
  add: { padding: spacing.lg, paddingBottom: spacing.sm },
  card: {
    marginHorizontal: spacing.lg,
    marginTop: spacing.sm,
    padding: spacing.md,
    borderRadius: 16,
    borderWidth: StyleSheet.hairlineWidth,
    gap: spacing.sm,
  },
  top: { flexDirection: "row", alignItems: "center", gap: spacing.md },
  name: { fontSize: font.body, fontWeight: "700" },
  amount: { fontSize: font.title, fontWeight: "800" },
  figures: { flexDirection: "row", justifyContent: "space-between" },
  small: { fontSize: font.body, fontWeight: "700" },
  actions: { flexDirection: "row", gap: spacing.sm },
  flex: { flex: 1, paddingHorizontal: spacing.sm },
});
