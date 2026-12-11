/**
 * Local date and `YYYY-MM` period helpers. Periods are calendar months and are
 * computed once at write time from the device's local timezone.
 */

const pad = (value: number) => String(value).padStart(2, "0");

/** `YYYY-MM-DD` in the device's local timezone. */
export function toLocalDate(date: Date): string {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

export function toPeriod(localDate: string): string {
  return localDate.slice(0, 7);
}

export function todayLocalDate(now: Date = new Date()): string {
  return toLocalDate(now);
}

export function currentPeriod(now: Date = new Date()): string {
  return toPeriod(toLocalDate(now));
}

export function addMonths(period: string, months: number): string {
  const [year, month] = period.split("-").map(Number);
  const date = new Date(year, month - 1 + months, 1);
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}`;
}

export function lastDayOfPeriod(period: string): string {
  const [year, month] = period.split("-").map(Number);
  const last = new Date(year, month, 0).getDate();
  return `${period}-${pad(last)}`;
}

export function firstDayOfPeriod(period: string): string {
  return `${period}-01`;
}

/** Parses `YYYY-MM-DD` as a local date (midnight). */
export function parseLocalDate(localDate: string): Date {
  const [year, month, day] = localDate.split("-").map(Number);
  return new Date(year, month - 1, day);
}

export function formatPeriod(period: string, locale: string, style: "long" | "short" = "long"): string {
  const [year, month] = period.split("-").map(Number);
  const date = new Date(year, month - 1, 1);
  try {
    return new Intl.DateTimeFormat(locale, { month: style, year: "numeric" }).format(date);
  } catch {
    return period;
  }
}

export function formatShortMonth(period: string, locale: string): string {
  const [year, month] = period.split("-").map(Number);
  try {
    return new Intl.DateTimeFormat(locale, { month: "short" }).format(new Date(year, month - 1, 1));
  } catch {
    return period.slice(5);
  }
}

export function formatLocalDate(localDate: string, locale: string): string {
  try {
    return new Intl.DateTimeFormat(locale, {
      weekday: "short",
      month: "short",
      day: "numeric",
      year: "numeric",
    }).format(parseLocalDate(localDate));
  } catch {
    return localDate;
  }
}

export function formatDateTime(epochMs: number, locale: string): string {
  try {
    return new Intl.DateTimeFormat(locale, {
      month: "short",
      day: "numeric",
      year: "numeric",
      hour: "numeric",
      minute: "2-digit",
    }).format(new Date(epochMs));
  } catch {
    return new Date(epochMs).toISOString();
  }
}

export function formatTime(epochMs: number, locale: string): string {
  try {
    return new Intl.DateTimeFormat(locale, { hour: "numeric", minute: "2-digit" }).format(
      new Date(epochMs),
    );
  } catch {
    return "";
  }
}

/** `epochMs` moved to another day (`YYYY-MM-DD`), keeping its local time of day. */
export function withLocalDate(epochMs: number, localDate: string): number {
  const time = new Date(epochMs);
  const day = parseLocalDate(localDate);
  day.setHours(time.getHours(), time.getMinutes(), time.getSeconds(), time.getMilliseconds());
  return day.getTime();
}

/** `YYYY-MM-DD` plus N months, clamped to the month's last day (Jan 31 + 1 → Feb 28/29). */
export function addMonthsToLocalDate(localDate: string, months: number): string {
  const [year, month, day] = localDate.split("-").map(Number);
  const lastDay = new Date(year, month - 1 + months + 1, 0).getDate();
  return toLocalDate(new Date(year, month - 1 + months, Math.min(day, lastDay)));
}
