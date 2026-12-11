import { StyleSheet, Text, View } from "react-native";

import { useSettings } from "@/providers/SettingsProvider";
import { formatLocalDate } from "@/shared/lib/dates";
import type { PlanView } from "@/shared/lib/installments";
import { font, spacing, useAppTheme } from "@/shared/theme/theme";

import { Muted, SectionHeader } from "./controls";
import { MoneyText } from "./MoneyText";

/**
 * The installments of a debt or credit: number, due date, amount and status
 * (paid, partly paid, next, overdue). Derived from the plan and what was paid.
 */
export function InstallmentSchedule({
  plan,
  paidMinor,
  today,
  receiving = false,
}: {
  plan: PlanView;
  /** Everything paid/received so far. */
  paidMinor: number;
  today: string;
  receiving?: boolean;
}) {
  const { colors } = useAppTheme();
  const { currency } = useSettings();
  return (
    <>
      <SectionHeader title={`Installments (${plan.paidCount} of ${plan.count} ${receiving ? "received" : "paid"})`} />
      {plan.interestMinor > 0 ? (
        <Muted style={styles.indent}>
          Includes interest of <MoneyText minor={plan.interestMinor} style={{ fontSize: font.small }} />, counted as{" "}
          {receiving ? "income" : "an expense"} a share in each payment.
        </Muted>
      ) : null}
      {plan.schedule.map((item) => {
        const before = item.cumulativeMinor - item.amountMinor;
        const paid = paidMinor >= item.cumulativeMinor;
        const partly = !paid && paidMinor > before;
        const overdue = !paid && item.dueDate < today;
        const isNext = plan.next?.index === item.index;
        const status = paid ? "Paid" : partly ? "Partly paid" : overdue ? "Overdue" : isNext ? "Next" : "";
        return (
          <View key={item.index} style={[styles.row, { borderColor: colors.border }]}>
            <Text style={[styles.number, { color: colors.textMuted }]}>{item.index + 1}</Text>
            <Text style={{ flex: 1, color: overdue ? colors.expense : colors.text, fontSize: font.small }}>
              {formatLocalDate(item.dueDate, currency.locale)}
              {status ? ` · ${status}` : ""}
            </Text>
            <MoneyText
              minor={item.amountMinor}
              style={{ fontSize: font.small, fontWeight: isNext ? "800" : "600", opacity: paid ? 0.5 : 1 }}
            />
          </View>
        );
      })}
    </>
  );
}

const styles = StyleSheet.create({
  indent: { paddingBottom: spacing.xs },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
    paddingVertical: spacing.xs,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  number: { width: 24, fontSize: font.small, fontWeight: "700", textAlign: "right" },
});
