import { StyleSheet, Text, View } from "react-native";

import { usePeriod } from "@/providers/PeriodProvider";
import { useSettings } from "@/providers/SettingsProvider";
import { IconBadge } from "@/shared/components/AppIcon";
import { Muted } from "@/shared/components/controls";
import { FloatingCard } from "@/shared/components/FloatingCard";
import { MoneyText } from "@/shared/components/MoneyText";
import { formatPeriod } from "@/shared/lib/dates";
import { font, spacing, useAppTheme } from "@/shared/theme/theme";

import { useCategoryOverview } from "../hooks/useAnalysis";
import { TrendBars } from "./TrendBars";

/** MoneyWallet's category overview: 6-month trend of one category incl. subcategories. */
export function CategoryOverviewCard({ id }: { id: number }) {
  const { period } = usePeriod();
  const { currency } = useSettings();
  const { colors } = useAppTheme();
  const { data } = useCategoryOverview(id, period);
  if (!data) {
    return (
      <FloatingCard title="Category overview">
        <Muted>This category no longer exists.</Muted>
      </FloatingCard>
    );
  }
  return (
    <FloatingCard title="Category overview">
      <View style={styles.hero}>
        <IconBadge name={data.icon} color={data.color} size={48} />
        <Text style={[styles.name, { color: colors.text }]}>{data.name}</Text>
        <Muted>6 months to {formatPeriod(period, currency.locale)} · includes subcategories</Muted>
      </View>
      <TrendBars points={data.trend} series={data.kind} />
      <View style={styles.line}>
        <Muted>Total</Muted>
        <MoneyText minor={data.totalMinor} tone={data.kind} style={styles.amount} />
      </View>
      <View style={styles.line}>
        <Muted>Monthly average</Muted>
        <MoneyText minor={data.averageMinor} tone={data.kind} style={styles.amount} />
      </View>
    </FloatingCard>
  );
}

const styles = StyleSheet.create({
  hero: { alignItems: "center", gap: spacing.xs },
  name: { fontSize: font.title, fontWeight: "800" },
  line: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  amount: { fontSize: font.body, fontWeight: "700" },
});
