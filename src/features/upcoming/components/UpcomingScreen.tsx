import { router } from "expo-router";
import { useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";

import { useSettings } from "@/providers/SettingsProvider";
import { IconBadge } from "@/shared/components/AppIcon";
import { Card, EmptyState, Muted, SectionHeader, SegmentedControl } from "@/shared/components/controls";
import { MoneyText } from "@/shared/components/MoneyText";
import { formatLocalDate } from "@/shared/lib/dates";
import { font, spacing, useAppTheme } from "@/shared/theme/theme";

import { useUpcoming } from "../hooks/useUpcoming";
import type { UpcomingItem } from "../services/upcomingService";

const RANGES = [
  { value: "7", label: "7 days" },
  { value: "30", label: "30 days" },
  { value: "90", label: "90 days" },
] as const;

function open(item: UpcomingItem) {
  if (item.kind === "recurrence") router.push({ pathname: "/recurrence", params: { id: String(item.id) } });
  else router.push({ pathname: "/debt-detail", params: { kind: item.kind, id: String(item.id) } });
}

function Row({ item }: { item: UpcomingItem }) {
  const { colors } = useAppTheme();
  const accent = item.tone === "income" ? colors.income : item.tone === "expense" ? colors.expense : colors.neutral;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityHint="Opens it"
      onPress={() => open(item)}
      style={({ pressed }) => [styles.row, { backgroundColor: pressed ? colors.surfaceAlt : colors.surface }]}
    >
      <IconBadge name={item.icon} color={item.color || accent} size={36} />
      <View style={{ flex: 1 }}>
        <Text numberOfLines={1} style={[styles.title, { color: colors.text }]}>
          {item.title}
        </Text>
        <Text numberOfLines={1} style={{ color: item.overdue ? colors.expense : colors.textMuted, fontSize: font.small }}>
          {item.overdue ? "Overdue · " : ""}
          {item.subtitle}
        </Text>
      </View>
      <View style={{ alignItems: "flex-end" }}>
        {item.amountMinor === null ? (
          <Text style={{ color: colors.textMuted, fontSize: font.small }}>Rate unknown</Text>
        ) : (
          <MoneyText
            minor={item.amountMinor}
            tone={item.tone === "neutral" ? "neutral" : item.tone}
            sign={item.tone === "neutral" ? "never" : "always"}
            style={styles.amount}
          />
        )}
        <Text style={{ color: item.balanceAfterMinor < 0 ? colors.expense : colors.textMuted, fontSize: font.small }}>
          {item.approximate ? "≈ " : ""}Balance <MoneyText minor={item.balanceAfterMinor} style={{ fontSize: font.small }} />
        </Text>
      </View>
    </Pressable>
  );
}

/**
 * Upcoming bills (owner request 2026-12-11): recurrences, debt and credit deadlines and
 * installments due in the next 7/30/90 days, with the expected Total balance after each.
 */
export function UpcomingScreen() {
  const { colors } = useAppTheme();
  const { currency } = useSettings();
  const [days, setDays] = useState<"7" | "30" | "90">("30");
  const { data } = useUpcoming(Number(days));

  const groups: { title: string; items: UpcomingItem[] }[] = [];
  for (const item of data?.items ?? []) {
    const title = item.overdue ? "Overdue" : formatLocalDate(item.date, currency.locale);
    const last = groups[groups.length - 1];
    if (last && last.title === title) last.items.push(item);
    else groups.push({ title, items: [item] });
  }

  return (
    <ScrollView contentContainerStyle={styles.list}>
      <View style={styles.selector}>
        <SegmentedControl options={[...RANGES]} value={days} onChange={setDays} />
      </View>
      {data ? (
        <Card style={styles.card}>
          <View style={styles.line}>
            <Text style={{ color: colors.textMuted }}>Total balance now</Text>
            <MoneyText minor={data.startMinor} style={styles.amount} />
          </View>
          <View style={styles.line}>
            <Text style={{ color: colors.textMuted }}>Coming in</Text>
            <MoneyText minor={data.inMinor} tone="income" style={styles.amount} />
          </View>
          <View style={styles.line}>
            <Text style={{ color: colors.textMuted }}>Going out</Text>
            <MoneyText minor={-data.outMinor} tone="expense" style={styles.amount} />
          </View>
          {data.lowest ? (
            <View style={[styles.line, styles.total, { borderColor: colors.border }]}>
              <Text style={{ color: data.lowest.minor < 0 ? colors.expense : colors.text, fontWeight: "700", flex: 1 }}>
                Lowest expected balance · {formatLocalDate(data.lowest.date, currency.locale)}
              </Text>
              <MoneyText minor={data.lowest.minor} tone={data.lowest.minor < 0 ? "expense" : "plain"} style={styles.amount} />
            </View>
          ) : null}
          <Muted>
            Expected Total balance if everything below happens. Card spending moves no cash until you pay the card, so
            it shows as 0 here; card installments and bills count when they are due.
          </Muted>
        </Card>
      ) : null}
      {data && data.items.length === 0 ? (
        <EmptyState
          title="Nothing due"
          message={`No recurrences, debts, credits or installments in the next ${days} days.`}
        />
      ) : null}
      {groups.map((group) => (
        <View key={group.title}>
          <SectionHeader title={group.title} />
          {group.items.map((item) => (
            <Row key={item.key} item={item} />
          ))}
        </View>
      ))}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  list: { paddingBottom: spacing.xxl },
  selector: { padding: spacing.lg, paddingBottom: spacing.sm },
  card: { marginHorizontal: spacing.lg, gap: spacing.sm },
  line: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", gap: spacing.md },
  total: { borderTopWidth: StyleSheet.hairlineWidth, paddingTop: spacing.sm },
  row: { flexDirection: "row", alignItems: "center", gap: spacing.md, paddingHorizontal: spacing.lg, minHeight: 60 },
  title: { fontSize: font.body, fontWeight: "600" },
  amount: { fontSize: font.body, fontWeight: "700" },
});
