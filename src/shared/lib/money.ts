/**
 * Money helpers. All stored amounts are integer minor units (centavos for PHP).
 * Parsing is a string operation; `parseFloat` is never used for stored values.
 */

export interface CurrencyFormat {
  code: string;
  symbol: string;
  exponent: number;
  locale: string;
}

const AMOUNT_PATTERN = /^\d+(\.\d*)?$|^\.\d+$/;

/** Parses "1,234.50" style user input into minor units. Returns null when invalid. */
export function parseAmountToMinor(input: string, exponent: number): number | null {
  const cleaned = input.replace(/[,\s]/g, "");
  if (!cleaned || !AMOUNT_PATTERN.test(cleaned)) return null;
  const [whole = "0", fraction = ""] = cleaned.split(".");
  if (fraction.length > exponent) return null;
  const minorText = (whole || "0") + fraction.padEnd(exponent, "0");
  const value = Number(minorText);
  if (!Number.isSafeInteger(value)) return null;
  return value;
}

/**
 * Evaluates a keypad expression made of numbers joined by `+` and `−`/`-`.
 * Arithmetic happens on integer minor units. Returns null when malformed.
 */
export function evaluateAmountExpression(expression: string, exponent: number): number | null {
  const normalized = expression.replace(/−/g, "-").replace(/\s/g, "");
  if (!normalized) return null;
  const tokens = normalized.match(/[+-]?[^+-]+/g);
  if (!tokens || tokens.join("") !== normalized) return null;
  let total = 0;
  for (const token of tokens) {
    const sign = token.startsWith("-") ? -1 : 1;
    const body = token.replace(/^[+-]/, "");
    const minor = parseAmountToMinor(body, exponent);
    if (minor === null) return null;
    total += sign * minor;
    if (!Number.isSafeInteger(total)) return null;
  }
  return total;
}

/** Converts minor units to an editable decimal string, e.g. 12345 -> "123.45". */
export function minorToInput(minor: number, exponent: number): string {
  const negative = minor < 0;
  const digits = String(Math.abs(minor)).padStart(exponent + 1, "0");
  const whole = exponent === 0 ? digits : digits.slice(0, -exponent);
  const fraction = exponent === 0 ? "" : digits.slice(-exponent).replace(/0+$/, "");
  return `${negative ? "-" : ""}${whole}${fraction ? "." + fraction : ""}`;
}

/** Minor units as a plain fixed decimal for files, e.g. 12345 -> "123.45", -500 -> "-5.00". No grouping. */
export function minorToDecimal(minor: number, exponent: number): string {
  const negative = minor < 0;
  const digits = String(Math.abs(minor)).padStart(exponent + 1, "0");
  const whole = exponent === 0 ? digits : digits.slice(0, -exponent);
  return `${negative ? "-" : ""}${whole}${exponent === 0 ? "" : "." + digits.slice(-exponent)}`;
}

export type SignDisplay = "auto" | "always" | "never";

/** Formats minor units for display, e.g. "₱1,234.50", "+₱20.00", "−₱5.00". */
export function formatMoney(
  minor: number,
  currency: CurrencyFormat,
  signDisplay: SignDisplay = "auto",
): string {
  const absolute = Math.abs(minor);
  const divisor = 10 ** currency.exponent;
  const whole = Math.trunc(absolute / divisor);
  const fraction = absolute % divisor;
  let wholeText: string;
  try {
    wholeText = new Intl.NumberFormat(currency.locale, { maximumFractionDigits: 0 }).format(whole);
  } catch {
    wholeText = String(whole).replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  }
  const fractionText =
    currency.exponent > 0 ? "." + String(fraction).padStart(currency.exponent, "0") : "";
  const body = `${currency.symbol}${wholeText}${fractionText}`;
  if (signDisplay === "never") return body;
  if (minor < 0) return `−${body}`;
  if (signDisplay === "always" && minor > 0) return `+${body}`;
  return body;
}

/**
 * Integer percentages that always sum to 100 (largest-remainder method).
 * Returns zeros when the total is zero.
 */
export function largestRemainderPercents(values: number[]): number[] {
  const total = values.reduce((sum, value) => sum + value, 0);
  if (total <= 0) return values.map(() => 0);
  const raw = values.map((value) => (value * 100) / total);
  const floors = raw.map(Math.floor);
  let remaining = 100 - floors.reduce((sum, value) => sum + value, 0);
  const order = raw
    .map((value, index) => ({ index, remainder: value - Math.floor(value) }))
    .sort((a, b) => b.remainder - a.remainder);
  for (const { index } of order) {
    if (remaining <= 0) break;
    floors[index] += 1;
    remaining -= 1;
  }
  return floors;
}
