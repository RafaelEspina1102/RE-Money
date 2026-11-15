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

function ensureSubscribed() {
  if (subscribed) return;
  subscribed = true;
  addDatabaseChangeListener(() => {
    if (pending === null) pending = setTimeout(flush, 16);
  });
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
