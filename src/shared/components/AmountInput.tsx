import { useCurrency } from "@/providers/SettingsProvider";
import { minorToInput, parseAmountToMinor } from "@/shared/lib/money";

import { TextField } from "./controls";

/** Parses the amount text into minor units; `null` when empty or invalid. */
export function useAmountParser(allowNegative = false) {
  const currency = useCurrency();
  return (text: string): number | null => {
    const trimmed = text.trim();
    const negative = allowNegative && trimmed.startsWith("-");
    const minor = parseAmountToMinor(negative ? trimmed.slice(1) : trimmed, currency.exponent);
    if (minor === null) return null;
    return negative ? -minor : minor;
  };
}

export function useMinorToInput() {
  const currency = useCurrency();
  return (minor: number) => minorToInput(minor, currency.exponent);
}

/** Text amount input used in floating cards (the full keypad is only in the + screen). */
export function AmountInput({
  label,
  value,
  onChange,
  error,
  allowNegative,
  autoFocus,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  error?: string | null;
  allowNegative?: boolean;
  autoFocus?: boolean;
}) {
  const currency = useCurrency();
  return (
    <TextField
      label={`${label} (${currency.symbol})`}
      value={value}
      onChangeText={(text) => onChange(text.replace(allowNegative ? /[^0-9.,-]/g : /[^0-9.,]/g, ""))}
      keyboardType={allowNegative ? "numbers-and-punctuation" : "decimal-pad"}
      placeholder="0.00"
      error={error}
      autoFocus={autoFocus}
    />
  );
}
