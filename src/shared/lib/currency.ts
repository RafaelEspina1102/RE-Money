/**
 * Foreign currencies for recurrences and exact conversion maths (pure, no I/O).
 * Rates are integers scaled by 10⁸ (home units per 1 foreign unit). Conversion
 * uses BigInt, so no floating-point error reaches stored amounts.
 */

export interface ForeignCurrency {
  code: string;
  symbol: string;
  name: string;
  /** Decimal places (JPY and KRW have none). */
  exponent: number;
}

/** The owner's short list (docs/features/recurrences.md). */
export const FOREIGN_CURRENCIES: readonly ForeignCurrency[] = [
  { code: "USD", symbol: "$", name: "US dollar", exponent: 2 },
  { code: "EUR", symbol: "€", name: "Euro", exponent: 2 },
  { code: "JPY", symbol: "¥", name: "Japanese yen", exponent: 0 },
  { code: "GBP", symbol: "£", name: "British pound", exponent: 2 },
  { code: "AUD", symbol: "A$", name: "Australian dollar", exponent: 2 },
  { code: "SGD", symbol: "S$", name: "Singapore dollar", exponent: 2 },
  { code: "HKD", symbol: "HK$", name: "Hong Kong dollar", exponent: 2 },
  { code: "KRW", symbol: "₩", name: "South Korean won", exponent: 0 },
  { code: "CNY", symbol: "CN¥", name: "Chinese yuan", exponent: 2 },
  { code: "CAD", symbol: "C$", name: "Canadian dollar", exponent: 2 },
];

export const RATE_SCALE = 100_000_000n;
const RATE_DECIMALS = 8;

export function findForeignCurrency(code: string | null | undefined): ForeignCurrency | undefined {
  return FOREIGN_CURRENCIES.find((currency) => currency.code === code);
}

/**
 * Converts a decimal rate (string or the number a JSON API returns) to an
 * integer × 10⁸, rounding half up at the 9th decimal. Returns null if invalid.
 */
export function toScaledRate(value: string | number): number | null {
  let text = typeof value === "number" ? (Number.isFinite(value) ? String(value) : "") : value.trim().replace(/,/g, "");
  if (/e/i.test(text)) {
    const n = Number(text);
    if (!Number.isFinite(n)) return null;
    text = n.toFixed(12);
  }
  if (!/^\d+(\.\d+)?$|^\.\d+$/.test(text)) return null;
  const [whole = "0", fraction = ""] = text.split(".");
  const padded = (fraction + "0".repeat(RATE_DECIMALS + 1)).slice(0, RATE_DECIMALS + 1);
  let scaled = BigInt(whole || "0") * RATE_SCALE + BigInt(padded.slice(0, RATE_DECIMALS));
  if (Number(padded[RATE_DECIMALS]) >= 5) scaled += 1n;
  if (scaled <= 0n || scaled > BigInt(Number.MAX_SAFE_INTEGER)) return null;
  return Number(scaled);
}

/** "63.72" style text for a scaled rate, trimmed to at most `decimals` places. */
export function formatScaledRate(rateScaled: number, decimals = 4): string {
  const whole = Math.trunc(rateScaled / 1e8);
  const fraction = String(rateScaled % 1e8).padStart(RATE_DECIMALS, "0").slice(0, decimals).replace(/0+$/, "");
  return fraction ? `${whole}.${fraction}` : String(whole);
}

/**
 * Exact conversion: foreign minor units → home minor units, rounded half up.
 * home = foreign × rate × 10^(homeExp − foreignExp)
 */
export function convertMinor(foreignMinor: number, rateScaled: number, foreignExponent: number, homeExponent: number): number {
  let numerator = BigInt(foreignMinor) * BigInt(rateScaled);
  let denominator = RATE_SCALE;
  const shift = homeExponent - foreignExponent;
  if (shift > 0) numerator *= 10n ** BigInt(shift);
  else if (shift < 0) denominator *= 10n ** BigInt(-shift);
  const result = (numerator * 2n + denominator) / (denominator * 2n);
  if (result > BigInt(Number.MAX_SAFE_INTEGER)) throw new Error("Converted amount is too large.");
  return Number(result);
}

/** Formats a foreign amount, e.g. "USD 15.99" or "JPY 1,500". */
export function formatForeign(minor: number, currency: ForeignCurrency): string {
  const divisor = 10 ** currency.exponent;
  const whole = Math.trunc(minor / divisor).toLocaleString("en-US");
  const fraction = currency.exponent > 0 ? "." + String(minor % divisor).padStart(currency.exponent, "0") : "";
  return `${currency.code} ${whole}${fraction}`;
}
