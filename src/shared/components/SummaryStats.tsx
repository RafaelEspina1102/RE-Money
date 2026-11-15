import { StyleSheet, Text, View } from "react-native";

import { font, spacing, useAppTheme } from "@/shared/theme/theme";

import { MoneyText, type MoneyTone } from "./MoneyText";

export interface Stat {
  label: string;
  minor: number;
  tone: MoneyTone;
}

/** A row of labelled totals used by every summary header. */
export function SummaryStats({ stats }: { stats: Stat[] }) {
  const { colors } = useAppTheme();
  return (
    <View style={styles.row}>
      {stats.map((stat) => (
        <View key={stat.label} style={styles.cell}>
          <Text style={[styles.label, { color: colors.textMuted }]}>{stat.label.toUpperCase()}</Text>
          <MoneyText
            minor={stat.minor}
            tone={stat.tone}
            label={stat.label}
            style={styles.value}
          />
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", paddingHorizontal: spacing.md, paddingVertical: spacing.sm },
  cell: { flex: 1, alignItems: "center", gap: 2 },
  label: { fontSize: 11, fontWeight: "700", letterSpacing: 0.6 },
  value: { fontSize: font.body, fontWeight: "700" },
});
