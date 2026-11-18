import { AlertTriangle } from "lucide-react-native";
import { Text, View } from "react-native";

import { font, radius, spacing, useAppTheme } from "@/shared/theme/theme";

import { useFormatMoney } from "./MoneyText";

/**
 * Non-blocking warning when a movement would leave an account below zero.
 * Negative balances are allowed (assumption A-02, as in MoneyWallet) but never hidden.
 */
export function NegativeBalanceWarning({
  accountName,
  resultMinor,
  credit = false,
}: {
  accountName: string;
  resultMinor: number;
  /** A credit account: going below zero means going over its credit limit. */
  credit?: boolean;
}) {
  const { colors } = useAppTheme();
  const formatMoney = useFormatMoney();
  if (resultMinor >= 0) return null;
  return (
    <View
      accessibilityLiveRegion="polite"
      style={{
        flexDirection: "row",
        gap: spacing.sm,
        alignItems: "center",
        padding: spacing.sm,
        borderRadius: radius.md,
        backgroundColor: colors.surfaceAlt,
      }}
    >
      <AlertTriangle size={18} color={colors.warning} />
      <Text style={{ flex: 1, color: colors.warning, fontSize: font.small, fontWeight: "600" }}>
        {credit
          ? `This goes ${formatMoney(-resultMinor)} over the credit limit of ${accountName}. You can still save it.`
          : `This will leave ${accountName} at ${formatMoney(resultMinor)}. You can still save it.`}
      </Text>
    </View>
  );
}
