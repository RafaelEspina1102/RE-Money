import { useCurrency } from "@/providers/SettingsProvider";
import { formatMoney } from "@/shared/lib/money";

/** Replaces `{1000}` in tutorial text with that amount in the user's currency, without decimals. */
export function useSampleText(): (text: string) => string {
  const currency = useCurrency();
  return (text) => text.replace(/\{(\d+)\}/g, (_, units: string) => formatMoney(Number(units), { ...currency, exponent: 0 }));
}

/** Converts a sample amount in whole units to minor units of the user's currency. */
export function useSampleMinor(): (units: number) => number {
  const { exponent } = useCurrency();
  return (units) => units * 10 ** exponent;
}
