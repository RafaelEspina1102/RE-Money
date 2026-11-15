import { Delete } from "lucide-react-native";
import { Pressable, StyleSheet, Text, View } from "react-native";

import { useCurrency } from "@/providers/SettingsProvider";
import { evaluateAmountExpression, formatMoney, minorToInput } from "@/shared/lib/money";
import { font, radius, spacing, useAppTheme } from "@/shared/theme/theme";

const KEYS = [
  ["7", "8", "9", "back"],
  ["4", "5", "6", "−"],
  ["1", "2", "3", "+"],
  ["C", "0", ".", "="],
] as const;

const isOperator = (char: string | undefined) => char === "+" || char === "−";

/**
 * Applies one key to the expression string. Pure, so the rules are easy to read:
 * no leading/double operators, one decimal point per number, at most `exponent`
 * decimals, and `=` collapses the expression to its result.
 */
export function applyKey(expression: string, key: string, exponent: number): string {
  if (key === "C") return "";
  if (key === "back") return expression.slice(0, -1);
  if (key === "=") {
    const result = evaluateAmountExpression(expression, exponent);
    return result === null ? expression : minorToInput(result, exponent);
  }
  const last = expression.slice(-1);
  if (isOperator(key)) {
    if (expression === "" || last === ".") return expression;
    return isOperator(last) ? expression.slice(0, -1) + key : expression + key;
  }
  const currentNumber = expression.split(/[+−]/).pop() ?? "";
  if (key === ".") {
    if (exponent === 0 || currentNumber.includes(".")) return expression;
    return expression + (currentNumber === "" ? "0." : ".");
  }
  if (currentNumber.includes(".") && currentNumber.split(".")[1].length >= exponent) return expression;
  if (currentNumber === "0") return expression.slice(0, -1) + key;
  if (currentNumber.replace(".", "").length >= 12) return expression;
  return expression + key;
}

export function AmountDisplay({
  expression,
  tone,
  currencyOverride,
}: {
  expression: string;
  tone: "income" | "expense" | "neutral";
  /** Show the amount in another currency (foreign recurrences). */
  currencyOverride?: { symbol: string; exponent: number };
}) {
  const settingsCurrency = useCurrency();
  const currency = currencyOverride ? { ...settingsCurrency, ...currencyOverride } : settingsCurrency;
  const { colors } = useAppTheme();
  const value = evaluateAmountExpression(expression, currency.exponent);
  const hasOperator = /[+−]/.test(expression.replace(/^[+−]/, ""));
  const color = tone === "income" ? colors.income : tone === "expense" ? colors.expense : colors.text;
  return (
    <View style={styles.display} accessibilityLiveRegion="polite">
      <Text
        numberOfLines={1}
        adjustsFontSizeToFit
        style={[styles.expression, { color }]}
        accessibilityLabel={`Amount ${expression || "0"}`}
      >
        {currency.symbol}
        {expression || "0"}
      </Text>
      {hasOperator && value !== null ? (
        <Text style={{ color: colors.textMuted, fontSize: font.body }}>= {formatMoney(value, currency)}</Text>
      ) : null}
    </View>
  );
}

export function AmountKeypad({ onKey }: { onKey: (key: string) => void }) {
  const { colors } = useAppTheme();
  return (
    <View style={styles.pad}>
      {KEYS.map((row) => (
        <View key={row.join()} style={styles.padRow}>
          {row.map((key) => {
            const accent = key === "=" || isOperator(key);
            return (
              <Pressable
                key={key}
                accessibilityRole="button"
                accessibilityLabel={key === "back" ? "Backspace" : key === "C" ? "Clear" : key === "−" ? "Minus" : key}
                onPress={() => onKey(key)}
                style={({ pressed }) => [
                  styles.key,
                  { backgroundColor: accent ? colors.surfaceAlt : colors.surface, opacity: pressed ? 0.6 : 1 },
                ]}
              >
                {key === "back" ? (
                  <Delete size={22} color={colors.text} />
                ) : (
                  <Text style={[styles.keyText, { color: accent ? colors.primary : colors.text }]}>{key}</Text>
                )}
              </Pressable>
            );
          })}
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  display: { alignItems: "flex-end", paddingHorizontal: spacing.lg, paddingVertical: spacing.sm },
  expression: { fontSize: 36, fontWeight: "800", fontVariant: ["tabular-nums"] },
  pad: { gap: spacing.xs, paddingHorizontal: spacing.sm },
  padRow: { flexDirection: "row", gap: spacing.xs },
  key: { flex: 1, height: 54, borderRadius: radius.md, alignItems: "center", justifyContent: "center" },
  keyText: { fontSize: 22, fontWeight: "600" },
});
