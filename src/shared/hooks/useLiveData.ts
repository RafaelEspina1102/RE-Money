import { useMemo, useSyncExternalStore } from "react";

import { getDatabaseVersion, onDatabaseChange } from "@/db/changes";

export interface LiveData<T> {
  data: T | undefined;
  error: unknown;
}

/**
 * Runs a synchronous service read and re-runs it whenever the database changes.
 *
 * `read` must be a service function (no SQL here). `deps` are the inputs the read
 * depends on (period, id, ...); they are compared by value.
 */
export function useLiveData<T>(read: () => T, deps: readonly unknown[]): LiveData<T> {
  const version = useSyncExternalStore(onDatabaseChange, getDatabaseVersion);
  const key = JSON.stringify(deps);
  return useMemo(() => {
    try {
      return { data: read(), error: undefined };
    } catch (error) {
      if (__DEV__) console.warn("useLiveData read failed", error);
      return { data: undefined, error };
    }
    // `read` is recreated every render; `key` and `version` capture what it depends on.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, version]);
}
