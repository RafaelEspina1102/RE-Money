import Constants from "expo-constants";
import * as DocumentPicker from "expo-document-picker";
import { File } from "expo-file-system";

import { db, type DbExecutor, runWrite } from "@/db/client";
import { findIntegrityViolations } from "@/db/diagnostics";
import { CURRENT_SCHEMA_VERSION, readSnapshot, serializeDatabase } from "@/db/snapshot";
import { validationError } from "@/shared/lib/errors";
import { toLocalDate } from "@/shared/lib/dates";
import { writeAndShare } from "@/shared/lib/shareFile";

import { ensureDebtExtraCategories } from "../../debts/services/debtExtraService";
import {
  BACKUP_TABLES,
  type BackupData,
  type BackupRow,
  type BackupTableKey,
  columnsOf,
  firstRecordCreatedAt,
  readAllTables,
  replaceAllData,
  TABLE_NAMES,
} from "../repositories/backupRepository";
import { readAllSettings, writeSetting } from "../repositories/settingsRepository";

/** Versioned JSON backup envelope (architecture §13.6). */
export const BACKUP_FORMAT_VERSION = 1;
const APP_ID = "re-money";

export interface BackupEnvelope {
  app: typeof APP_ID;
  formatVersion: number;
  schemaVersion: number;
  appVersion: string;
  exportedAt: string;
  currencyCode: string;
  data: BackupData;
}

export interface BackupSummary {
  exportedAt: string | null;
  source: "json" | "sqlite";
  accounts: number;
  categories: number;
  transactions: number;
  debts: number;
  credits: number;
  savingsGoals: number;
  budgets: number;
  recurrences: number;
}

const appVersion = () => Constants.expoConfig?.version ?? "unknown";
const stamp = () => new Date().toISOString().slice(0, 16).replace(/[-:T]/g, "");

export function buildBackup(): BackupEnvelope {
  const data = readAllTables(db);
  const currency = data.settings.find((row) => row.key === "currency_code")?.value;
  return {
    app: APP_ID,
    formatVersion: BACKUP_FORMAT_VERSION,
    schemaVersion: CURRENT_SCHEMA_VERSION,
    appVersion: appVersion(),
    exportedAt: new Date().toISOString(),
    currencyCode: typeof currency === "string" ? currency : "PHP",
    data,
  };
}

const BACKUP_DIALOG = "Save RE-Money backup";

/**
 * When the last backup was exported (ISO time), for the backup reminder. The share
 * sheet can't tell whether the file was actually saved, so opening it counts.
 */
const LAST_BACKUP_KEY = "last_backup_at";

function writeLastBackup(ex: DbExecutor, iso: string) {
  if (!Number.isNaN(Date.parse(iso))) writeSetting(ex, LAST_BACKUP_KEY, iso);
}

export interface BackupStatus {
  /** Local date of the last export, or null if never. */
  lastBackupDate: string | null;
  /** Local date the oldest record still in the app was entered, or null when there are no records. */
  firstRecordDate: string | null;
}

export function getBackupStatus(ex: DbExecutor = db): BackupStatus {
  const raw = readAllSettings(ex)[LAST_BACKUP_KEY];
  const last = raw ? Date.parse(raw) : Number.NaN;
  const first = firstRecordCreatedAt(ex);
  return {
    lastBackupDate: Number.isNaN(last) ? null : toLocalDate(new Date(last)),
    firstRecordDate: first === null ? null : toLocalDate(new Date(first)),
  };
}

/** Primary backup: portable, inspectable JSON. Read-only for the database. */
export async function exportJsonBackup(): Promise<void> {
  const envelope = buildBackup();
  await writeAndShare(`re-money-backup-${stamp()}.json`, JSON.stringify(envelope), "application/json", BACKUP_DIALOG);
  await runWrite((tx) => writeLastBackup(tx, envelope.exportedAt));
}

/** Exact copy of the database file, for advanced users. */
export async function exportDatabaseFile(): Promise<void> {
  const bytes = await serializeDatabase();
  await writeAndShare(`re-money-${stamp()}.db`, bytes, "application/vnd.sqlite3", BACKUP_DIALOG);
  await runWrite((tx) => writeLastBackup(tx, new Date().toISOString()));
}

// ---------- validation ----------

const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

function fail(message: string): never {
  throw validationError(`This backup can't be restored: ${message}`);
}

function checkRows(key: BackupTableKey, rows: unknown): BackupRow[] {
  if (!Array.isArray(rows)) fail(`"${key}" is missing.`);
  const columns = columnsOf(key);
  const ids = new Set<unknown>();
  rows.forEach((row, index) => {
    if (!isObject(row)) fail(`${key} #${index + 1} is not a record.`);
    for (const column of columns) {
      const value = row[column.name];
      if (value === undefined || value === null) {
        if (column.notNull && !column.hasDefault && !(column.primary && column.dataType === "number")) {
          fail(`${key} #${index + 1} has no ${column.name}.`);
        }
        continue;
      }
      const numeric = column.dataType === "number" || column.dataType === "boolean" || column.dataType === "date";
      if (numeric ? !Number.isSafeInteger(value) : typeof value !== "string") {
        fail(`${key} #${index + 1} has an invalid ${column.name}.`);
      }
    }
    const id =
      key === "settings" ? row.key : key === "exchangeRates" ? `${row.currency}|${row.home_currency}|${row.rate_date}` : row.id;
    if (ids.has(id)) fail(`${key} has a duplicate id ${String(id)}.`);
    ids.add(id);
  });
  return rows as BackupRow[];
}

function checkReferences(data: BackupData) {
  const idSet = (rows: BackupRow[]) => new Set(rows.map((row) => row.id));
  const accounts = idSet(data.accounts);
  const categories = idSet(data.categories);
  const debts = idSet(data.debts);
  const credits = idSet(data.credits);
  const goals = idSet(data.savingsGoals);
  const transactions = idSet(data.transactions);
  const recurrences = idSet(data.recurrences);
  const ref = (rows: BackupRow[], column: string, target: Set<unknown>, label: string) => {
    for (const row of rows) {
      const value = row[column];
      if (value !== null && value !== undefined && !target.has(value)) {
        fail(`${label} ${String(row.id)} points to a missing ${column.replace(/_id$/, "")}.`);
      }
    }
  };
  ref(data.categories, "parent_id", categories, "category");
  ref(data.debts, "account_id", accounts, "debt");
  ref(data.debts, "secured_account_id", accounts, "debt");
  ref(data.credits, "account_id", accounts, "credit");
  ref(data.credits, "source_transaction_id", transactions, "credit");
  ref(data.savingsGoals, "account_id", accounts, "savings goal");
  ref(data.recurrences, "account_id", accounts, "recurrence");
  ref(data.recurrences, "to_account_id", accounts, "recurrence");
  ref(data.recurrences, "category_id", categories, "recurrence");
  ref(data.transactions, "recurrence_id", recurrences, "record");
  ref(data.transactions, "category_id", categories, "record");
  ref(data.transactions, "debt_id", debts, "record");
  ref(data.transactions, "credit_id", credits, "record");
  ref(data.transactions, "savings_goal_id", goals, "record");
  ref(data.transactionEntries, "transaction_id", transactions, "entry");
  ref(data.transactionEntries, "account_id", accounts, "entry");
  ref(data.budgets, "category_id", categories, "budget");
}

/** Validates a parsed backup before anything is written (architecture §13.6). */
export function validateBackup(input: unknown): BackupEnvelope {
  if (!isObject(input) || input.app !== APP_ID) fail("it is not a RE-Money backup.");
  const formatVersion = input.formatVersion;
  if (!Number.isInteger(formatVersion) || (formatVersion as number) < 1) fail("unknown backup format.");
  if ((formatVersion as number) > BACKUP_FORMAT_VERSION) fail("it was made by a newer version of RE-Money. Update the app first.");
  const schemaVersion = Number(input.schemaVersion ?? 0);
  if (schemaVersion > CURRENT_SCHEMA_VERSION) fail("it was made by a newer version of RE-Money. Update the app first.");
  if (!isObject(input.data)) fail("it has no data.");
  const raw = input.data;
  const data = {} as BackupData;
  for (const key of Object.keys(BACKUP_TABLES) as BackupTableKey[]) {
    // Tables added after format v1 shipped may be absent from older backups.
    const optional = key === "settings" || key === "recurrences" || key === "exchangeRates";
    data[key] = checkRows(key, raw[key] ?? (optional ? [] : undefined));
  }
  checkReferences(data);
  return {
    app: APP_ID,
    formatVersion: formatVersion as number,
    schemaVersion,
    appVersion: typeof input.appVersion === "string" ? input.appVersion : "unknown",
    exportedAt: typeof input.exportedAt === "string" ? input.exportedAt : "",
    currencyCode: typeof input.currencyCode === "string" ? input.currencyCode : "PHP",
    data,
  };
}

export function summarizeBackup(envelope: BackupEnvelope, source: "json" | "sqlite"): BackupSummary {
  const { data } = envelope;
  return {
    exportedAt: envelope.exportedAt || null,
    source,
    accounts: data.accounts.length,
    categories: data.categories.length,
    transactions: data.transactions.length,
    debts: data.debts.length,
    credits: data.credits.length,
    savingsGoals: data.savingsGoals.length,
    budgets: data.budgets.length,
    recurrences: data.recurrences.length,
  };
}

/** Builds an envelope from an exact `.db` backup so it goes through the same validation. */
export async function envelopeFromSnapshot(bytes: Uint8Array): Promise<BackupEnvelope> {
  let snapshot: Awaited<ReturnType<typeof readSnapshot>>;
  try {
    snapshot = await readSnapshot(bytes);
  } catch {
    fail("the file is not a readable RE-Money database.");
  }
  const data = {} as Record<string, unknown>;
  for (const key of Object.keys(BACKUP_TABLES) as BackupTableKey[]) {
    data[key] = snapshot.tables[TABLE_NAMES[key] as keyof typeof snapshot.tables] ?? [];
  }
  return validateBackup({
    app: APP_ID,
    formatVersion: BACKUP_FORMAT_VERSION,
    schemaVersion: snapshot.schemaVersion,
    exportedAt: "",
    data,
  });
}

export interface PickedBackup {
  envelope: BackupEnvelope;
  summary: BackupSummary;
  fileName: string;
}

/** Lets the user choose a `.json` or `.db` backup, then parses and validates it. Writes nothing. */
export async function pickBackup(): Promise<PickedBackup | null> {
  const result = await DocumentPicker.getDocumentAsync({ copyToCacheDirectory: true, multiple: false, type: "*/*" });
  if (result.canceled || !result.assets?.[0]) return null;
  const asset = result.assets[0];
  const file = new File(asset.uri);
  const isSqlite = /\.(db|sqlite3?)$/i.test(asset.name) || asset.mimeType?.includes("sqlite");
  if (isSqlite) {
    const envelope = await envelopeFromSnapshot(await file.bytes());
    return { envelope, summary: summarizeBackup(envelope, "sqlite"), fileName: asset.name };
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(await file.text());
  } catch {
    fail("the file is not valid JSON or a RE-Money database.");
  }
  const envelope = validateBackup(parsed);
  return { envelope, summary: summarizeBackup(envelope, "json"), fileName: asset.name };
}

/**
 * Replaces all local data with the backup in one transaction. If any row is
 * rejected, or the restored ledger breaks an integrity rule, nothing changes.
 */
export async function restoreBackup(envelope: BackupEnvelope): Promise<void> {
  const clean = validateBackup(envelope);
  return runWrite((tx) => {
    replaceAllData(tx, clean.data);
    // The restored settings are the backup's own: it was made at `exportedAt` (empty for a .db file).
    if (clean.exportedAt) writeLastBackup(tx, clean.exportedAt);
    // Backups from before 2026-12-03 have no categories for debt extras.
    ensureDebtExtraCategories(tx);
    const violations = findIntegrityViolations(tx);
    if (violations.length > 0) {
      fail(`its records are inconsistent (${violations[0].check}).`);
    }
  });
}
