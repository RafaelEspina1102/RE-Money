import { router } from "expo-router";
import { Plus } from "lucide-react-native";
import { useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";

import { useSettings } from "@/providers/SettingsProvider";
import { IconBadge } from "@/shared/components/AppIcon";
import { Button, EmptyState, Muted, SegmentedControl } from "@/shared/components/controls";
import { MoneyText } from "@/shared/components/MoneyText";
import { formatDateTime, formatLocalDate } from "@/shared/lib/dates";
import { formatMoney } from "@/shared/lib/money";
import { font, spacing, useAppTheme } from "@/shared/theme/theme";

import { useRecurrencesList } from "../hooks/useRecurrences";
import type { RecurrenceView } from "../services/recurrenceService";
import type { RecurrenceKind } from "./RecurrenceForm";

function RecurrenceRow({ item }: { item: RecurrenceView }) {
  const { colors } = useAppTheme();
  const { currency } = useSettings();
  const status = item.blocked
    ? item.blocked
    : item.ended
      ? `Ended${item.endDate ? ` on ${formatLocalDate(item.endDate, currency.locale)}` : ""}`
      : `Next: ${formatDateTime(item.nextAt ?? 0, currency.locale)}`;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityHint="Edit or delete this recurrence"
      onPress={() => router.push({ pathname: "/recurrence", params: { id: String(item.id) } })}
      style={({ pressed }) => [styles.row, { backgroundColor: pressed ? colors.surfaceAlt : colors.surface, opacity: item.ended ? 0.6 : 1 }]}
    >
      <IconBadge name={item.icon} color={item.color} />
      <View style={styles.text}>
        <Text numberOfLines={1} style={[styles.title, { color: colors.text }]}>
          {item.title}
        </Text>
        <Text numberOfLines={1} style={{ color: colors.textMuted, fontSize: font.small }}>
          {item.ruleLabel} · {item.subtitle}
          {item.note ? ` · ${item.note}` : ""}
        </Text>
        <Text style={{ color: item.blocked ? colors.warning : colors.textMuted, fontSize: font.small, fontWeight: item.blocked ? "700" : "400" }}>
          {status}
        </Text>
      </View>
      {item.foreign ? (
        <View style={{ alignItems: "flex-end" }}>
          <Text style={[styles.amount, { color: item.type === "income" ? colors.income : colors.expense }]}>
            {item.type === "income" ? "+" : "−"}
            {item.foreign.label}
          </Text>
          <Text style={{ color: colors.textMuted, fontSize: font.small }}>
            {item.foreign.approxHomeMinor !== null ? `≈ ${formatMoney(item.foreign.approxHomeMinor, currency)}` : "no rate yet"}
          </Text>
        </View>
      ) : item.type === "transfer" ? (
        <MoneyText minor={item.amountMinor} tone="neutral" style={styles.amount} />
      ) : (
        <MoneyText minor={item.amountMinor} tone={item.type} style={styles.amount} />
      )}
    </Pressable>
  );
}

/** Sidebar → Recurrences, with Transactions and Transfer tabs (MoneyWallet recurrences). */
export function RecurrencesScreen() {
  const { data } = useRecurrencesList();
  const [tab, setTab] = useState<RecurrenceKind>("transaction");
  const items = tab === "transaction" ? (data?.transactions ?? []) : (data?.transfers ?? []);
  return (
    <ScrollView contentContainerStyle={styles.list}>
      <View style={styles.tabs}>
        <SegmentedControl
          options={[
            { value: "transaction", label: "Transactions" },
            { value: "transfer", label: "Transfer" },
          ]}
          value={tab}
          onChange={setTab}
        />
      </View>
      <View style={styles.add}>
        <Button
          label={tab === "transaction" ? "Add recurring transaction" : "Add recurring transfer"}
          icon={<Plus size={18} color="#FFFFFF" />}
          onPress={() => router.push({ pathname: "/recurrence", params: { kind: tab } })}
        />
        <Muted>
          Each occurrence is added to Records automatically when it&apos;s due (checked whenever you open the app), and
          counts in Analysis and Budget like any other record.
        </Muted>
      </View>
      {items.length === 0 ? (
        <EmptyState
          title={tab === "transaction" ? "No recurring transactions" : "No recurring transfers"}
          message={tab === "transaction" ? "For example rent, salary or subscriptions." : "For example moving savings to the bank every payday."}
        />
      ) : (
        items.map((item) => <RecurrenceRow key={item.id} item={item} />)
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  list: { paddingBottom: spacing.xxl },
  tabs: { padding: spacing.lg, paddingBottom: spacing.sm },
  add: { paddingHorizontal: spacing.lg, paddingBottom: spacing.md, gap: spacing.sm },
  row: { flexDirection: "row", alignItems: "center", gap: spacing.md, paddingHorizontal: spacing.lg, paddingVertical: spacing.md },
  text: { flex: 1, gap: 2 },
  title: { fontSize: font.body, fontWeight: "700" },
  amount: { fontSize: font.body, fontWeight: "700" },
});
