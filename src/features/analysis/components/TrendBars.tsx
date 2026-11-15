import { StyleSheet, Text, View } from "react-native";

import { useSettings } from "@/providers/SettingsProvider";
import { useFormatMoney } from "@/shared/components/MoneyText";
import { formatShortMonth } from "@/shared/lib/dates";
import { font, spacing, useAppTheme } from "@/shared/theme/theme";

import type { TrendPoint } from "../services/analysisService";

/**
 * MoneyWallet-style monthly overview: income vs expense bars per month with the
 * net below. `series` limits it to one side (category overview).
 */
export function TrendBars({
  points,
  series = "both",
  height = 120,
}: {
  points: TrendPoint[];
  series?: "both" | "income" | "expense";
  height?: number;
}) {
  const { colors } = useAppTheme();
  const { currency } = useSettings();
  const formatMoney = useFormatMoney();
  const max = Math.max(
    1,
    ...points.map((point) =>
      series === "income" ? point.incomeMinor : series === "expense" ? point.expenseMinor : Math.max(point.incomeMinor, point.expenseMinor),
    ),
  );
  const bar = (value: number, color: string) => (
    <View style={[styles.bar, { height: Math.max((value / max) * height, value > 0 ? 2 : 0), backgroundColor: color }]} />
  );
  return (
    <View>
      <View style={[styles.chart, { height }]}>
        {points.map((point) => (
          <View
            key={point.period}
            style={styles.group}
            accessible
            accessibilityLabel={`${formatShortMonth(point.period, currency.locale)}: income ${formatMoney(point.incomeMinor)}, expense ${formatMoney(point.expenseMinor)}`}
          >
            {series !== "expense" ? bar(point.incomeMinor, colors.income) : null}
            {series !== "income" ? bar(point.expenseMinor, colors.expense) : null}
          </View>
        ))}
      </View>
      <View style={styles.labels}>
        {points.map((point) => (
          <View key={point.period} style={styles.labelCell}>
            <Text style={[styles.month, { color: colors.textMuted }]}>{formatShortMonth(point.period, currency.locale)}</Text>
            {series === "both" ? (
              <Text
                numberOfLines={1}
                adjustsFontSizeToFit
                style={[styles.net, { color: point.netMinor < 0 ? colors.expense : point.netMinor > 0 ? colors.income : colors.textMuted }]}
              >
                {point.netMinor === 0 ? "–" : formatMoney(point.netMinor, "always")}
              </Text>
            ) : null}
          </View>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  chart: { flexDirection: "row", alignItems: "flex-end", gap: spacing.sm },
  group: { flex: 1, flexDirection: "row", alignItems: "flex-end", justifyContent: "center", gap: 3 },
  bar: { width: 12, borderTopLeftRadius: 4, borderTopRightRadius: 4 },
  labels: { flexDirection: "row", gap: spacing.sm, marginTop: spacing.xs },
  labelCell: { flex: 1, alignItems: "center" },
  month: { fontSize: font.small, fontWeight: "700" },
  net: { fontSize: 10, fontWeight: "700" },
});
