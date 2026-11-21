import { addDatabaseChangeListener } from "expo-sqlite";

/**
 * Coalesced "the database changed" notifications.
 *
 * expo-sqlite fires one event per changed row. A single ledger write touches
 * several tables, so listeners are notified once per burst instead. Requires
 * `enableChangeListener: true` in `client.ts`.
 */
type Listener = () => void;

const listeners = new Set<Listener>();
let pending: ReturnType<typeof setTimeout> | null = null;
let subscribed = false;
let version = 0;

function flush() {
  pending = null;
  version += 1;
  for (const listener of [...listeners]) listener();
}

function schedule() {
  if (pending === null) pending = setTimeout(flush, 16);
}

function ensureSubscribed() {
  if (subscribed) return;
  subscribed = true;
  addDatabaseChangeListener(schedule);
}

/**
 * Tells every live read that the database changed. `runWrite` calls it after each
 * commit because SQLite's change hook misses some writes: a `DELETE` without a
 * `WHERE` (the "truncate optimization") fires no row events at all. Also used by
 * Settings → Reload to re-read everything.
 */
export function notifyDatabaseChanged(): void {
  schedule();
}

export function onDatabaseChange(listener: Listener): () => void {
  ensureSubscribed();
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** Monotonic counter bumped after each coalesced change burst. */
export function getDatabaseVersion(): number {
  return version;
}
