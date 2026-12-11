/**
 * CSV for spreadsheets (RFC 4180): comma separated, CRLF line ends, fields quoted
 * when they contain a comma, quote or line break. A UTF-8 byte order mark makes
 * Excel read symbols like ₱ correctly.
 */

const BOM = "﻿";

function quote(field: string): string {
  return /[",\r\n]/.test(field) ? `"${field.replace(/"/g, '""')}"` : field;
}

/**
 * Text typed by the user (names, notes). A spreadsheet runs a cell that starts with
 * = + - @ as a formula, so such text gets a leading apostrophe (shown as plain text).
 */
export function csvText(value: string | null | undefined): string {
  const text = value ?? "";
  return /^[=+\-@\t\r]/.test(text) ? `'${text}` : text;
}

export function toCsv(header: string[], rows: string[][]): string {
  return BOM + [header, ...rows].map((row) => row.map(quote).join(",")).join("\r\n") + "\r\n";
}
