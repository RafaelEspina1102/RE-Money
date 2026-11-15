import { type StyleProp, Text, type TextStyle } from "react-native";

import { useCurrency } from "@/providers/SettingsProvider";
import { formatMoney, type SignDisplay } from "@/shared/lib/money";
import { useAppTheme } from "@/shared/theme/theme";

export type MoneyTone = "income" | "expense" | "neutral" | "auto" | "plain";

/**
 * Formatted amount. Colour is never the only signal: income/expense also get a
 * `+`/`−` sign (architecture §4.12).
 */
export function MoneyText({
  minor,
  tone = "plain",
  sign = "auto",
  style,
  label,
}: {
  minor: number;
  tone?: MoneyTone;
  sign?: SignDisplay;
  style?: StyleProp<TextStyle>;
  label?: string;
}) {
  const currency = useCurrency();
  const { colors } = useAppTheme();
  const resolved = tone === "auto" ? (minor > 0 ? "income" : minor < 0 ? "expense" : "plain") : tone;
  const color =
    resolved === "income"
      ? colors.income
      : resolved === "expense"
        ? colors.expense
        : resolved === "neutral"
          ? colors.neutral
          : colors.text;
  let text: string;
  if (tone === "income") text = formatMoney(Math.abs(minor), currency, sign === "never" ? "never" : "always");
  else if (tone === "expense") text = sign === "never" ? formatMoney(Math.abs(minor), currency, "never") : `−${formatMoney(Math.abs(minor), currency, "never")}`;
  else text = formatMoney(minor, currency, sign);
  return (
    <Text
      style={[{ color, fontVariant: ["tabular-nums"] }, style]}
      accessibilityLabel={label ? `${label}: ${text}` : text}
    >
      {text}
    </Text>
  );
}

export function useFormatMoney() {
  const currency = useCurrency();
  return (minor: number, sign: SignDisplay = "auto") => formatMoney(minor, currency, sign);
}
