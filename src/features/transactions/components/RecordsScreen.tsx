import { router } from "expo-router";
import { Repeat } from "lucide-react-native";
import { Pressable, SectionList, StyleSheet, Text, View } from "react-native";

import { usePeriod } from "@/providers/PeriodProvider";
import { useSettings } from "@/providers/SettingsProvider";
import { IconBadge } from "@/shared/components/AppIcon";
import { Button, EmptyState } from "@/shared/components/controls";
import { MoneyText } from "@/shared/components/MoneyText";
import { formatLocalDate } from "@/shared/lib/dates";
import { font, spacing, useAppTheme } from "@/shared/theme/theme";

import { useRecords } from "../hooks/useTransactions";
import { isFiltered, NO_FILTER, type RecordFilter, type RecordRow } from "../services/recordsService";

export function RecordRowView({ row }: { row: RecordRow }) {
  const { colors } = useAppTheme();
  const tone = row.tone === "neutral" ? "neutral" : row.tone;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityHint="Opens the record"
      onPress={() => router.push({ pathname: "/record", params: { id: String(row.id), part: row.part } })}
      style={({ pressed }) => [styles.row, { backgroundColor: pressed ? colors.surfaceAlt : colors.surface }]}
    >
      <IconBadge name={row.icon} color={row.color} />
      <View style={styles.rowText}>
        <View style={styles.titleRow}>
          <Text numberOfLines={1} style={[styles.title, { color: colors.text, flexShrink: 1 }]}>
            {row.title}
          </Text>
          {row.recurring ? <Repeat size={13} color={colors.textMuted} accessibilityLabel="Recurring" /> : null}
        </View>
        <Text numberOfLines={1} style={[styles.subtitle, { color: colors.textMuted }]}>
          {row.subtitle}
          {row.foreign ? ` · ${row.foreign.label} @ ${row.foreign.rateLabel}` : ""}
          {row.note ? ` · ${row.note}` : ""}
        </Text>
      </View>
      <View style={styles.amount}>
        {tone === "neutral" ? (
          <MoneyText minor={row.signedMinor === 0 ? row.amountMinor : row.signedMinor} tone="neutral" sign={row.signedMinor === 0 ? "auto" : "always"} style={styles.money} />
        ) : (
          <MoneyText minor={row.amountMinor} tone={tone} style={styles.money} />
        )}
        {row.isFuture ? <Text style={[styles.future, { color: colors.warning }]}>Scheduled</Text> : null}
      </View>
    </Pressable>
  );
}

export function RecordsScreen({ hasAccounts, filter = NO_FILTER }: { hasAccounts: boolean; filter?: RecordFilter }) {
  const { period } = usePeriod();
  const { currency } = useSettings();
  const { colors } = useAppTheme();
  const { data } = useRecords(period, filter);
  const sections = (data ?? []).map((group) => ({ key: group.localDate, group, data: group.rows }));

  return (
    <SectionList
      sections={sections}
      keyExtractor={(row) => `${row.id}-${row.part}`}
      contentContainerStyle={styles.list}
      renderSectionHeader={({ section }) => (
        <View style={[styles.sectionHeader, { backgroundColor: colors.background }]}>
          <Text style={[styles.sectionTitle, { color: colors.textMuted }]}>
            {formatLocalDate(section.group.localDate, currency.locale)}
          </Text>
          {section.group.netMinor !== 0 ? (
            <MoneyText minor={section.group.netMinor} tone="auto" sign="always" style={styles.sectionNet} />
          ) : null}
        </View>
      )}
      renderItem={({ item }) => <RecordRowView row={item} />}
      ItemSeparatorComponent={() => <View style={[styles.separator, { backgroundColor: colors.border }]} />}
      ListEmptyComponent={
        hasAccounts ? (
          isFiltered(filter) ? (
            <EmptyState title="No matching records" message="Nothing this month matches the filter. Change or clear it above." />
          ) : (
            <EmptyState title="No records this month" message="Tap + to add an income, expense or transfer." />
          )
        ) : (
          <EmptyState
            title="Welcome to RE-Money"
            message="Add your first account and category to start recording."
            action={
              <View style={{ gap: spacing.sm, alignSelf: "stretch" }}>
                <Button label="Add an account" onPress={() => router.push("/account")} />
                {/* MoneyWallet asks on first start: new here, or restore a previous backup? */}
                <Button label="Restore a backup" variant="secondary" onPress={() => router.push("/settings")} />
              </View>
            }
          />
        )
      }
    />
  );
}

const styles = StyleSheet.create({
  list: { paddingBottom: 140 },
  sectionHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.lg,
    paddingBottom: spacing.xs,
  },
  sectionTitle: { fontSize: font.small, fontWeight: "700" },
  sectionNet: { fontSize: font.small, fontWeight: "700" },
  row: { flexDirection: "row", alignItems: "center", gap: spacing.md, paddingHorizontal: spacing.lg, minHeight: 64, paddingVertical: spacing.sm },
  rowText: { flex: 1, gap: 2 },
  titleRow: { flexDirection: "row", alignItems: "center", gap: 6 },
  title: { fontSize: font.body, fontWeight: "600" },
  subtitle: { fontSize: font.small },
  amount: { alignItems: "flex-end" },
  money: { fontSize: font.body, fontWeight: "700" },
  future: { fontSize: 11, fontWeight: "700" },
  separator: { height: StyleSheet.hairlineWidth, marginLeft: 72 },
});
