import { ArrowRight } from "lucide-react-native";
import { StyleSheet, Text, View } from "react-native";

import { font, radius, spacing, useAppTheme } from "@/shared/theme/theme";

import { IconBadge } from "./AppIcon";
import { useFormatMoney } from "./MoneyText";

export interface BalancePreviewRow {
  accountId: number;
  accountName: string;
  icon: string;
  color: string;
  currentMinor: number;
  afterMinor: number;
  /** Credit accounts show available credit, not a balance. */
  credit?: boolean;
}

/**
 * Each affected account's balance now and after saving the entry being edited. With `wrap`, the amounts move below a
 * name that doesn't fit beside them; without it the name is cut off, so the height never changes.
 */
export function BalancePreview({ rows, wrap = false }: { rows: BalancePreviewRow[]; wrap?: boolean }) {
  const { colors } = useAppTheme();
  const formatMoney = useFormatMoney();
  if (rows.length === 0) return null;
  return (
    <View style={[styles.box, { backgroundColor: colors.surfaceAlt }]}>
      {rows.map((row) => {
        const now = formatMoney(row.currentMinor);
        const after = formatMoney(row.afterMinor);
        const suffix = row.credit ? " available" : "";
        return (
          <View
            key={row.accountId}
            style={[styles.row, wrap && styles.wrap]}
            accessible
            accessibilityLabel={`${row.accountName}: now ${now}${suffix}, after ${after}${suffix}`}
          >
            <View style={[styles.account, wrap ? styles.accountWrap : styles.accountFill]}>
              <IconBadge name={row.icon} color={row.color} size={28} />
              <Text numberOfLines={1} style={[styles.name, { color: colors.text }]}>
                {row.accountName}
              </Text>
            </View>
            <View style={styles.amounts}>
              <View style={styles.amount}>
                <Text style={[styles.label, { color: colors.textMuted }]}>{row.credit ? "Available" : "Now"}</Text>
                <Text style={[styles.value, { color: colors.text }]}>{now}</Text>
              </View>
              <ArrowRight size={16} color={colors.textMuted} />
              <View style={styles.amount}>
                <Text style={[styles.label, { color: colors.textMuted }]}>After</Text>
                <Text style={[styles.value, { color: row.afterMinor < 0 ? colors.expense : colors.text }]}>{after}</Text>
              </View>
            </View>
          </View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  box: { padding: spacing.sm, borderRadius: radius.md, gap: spacing.sm },
  row: { flexDirection: "row", alignItems: "center", gap: spacing.sm },
  wrap: { flexWrap: "wrap", rowGap: spacing.xs },
  account: { flexDirection: "row", alignItems: "center", gap: spacing.sm },
  accountFill: { flex: 1 },
  accountWrap: { flexGrow: 1, maxWidth: "100%" },
  name: { flexShrink: 1, fontSize: font.body, fontWeight: "600" },
  amounts: { marginLeft: "auto", flexDirection: "row", alignItems: "center", gap: spacing.sm },
  amount: { alignItems: "flex-end" },
  label: { fontSize: font.small },
  value: { fontSize: font.body, fontWeight: "700", fontVariant: ["tabular-nums"] },
});
