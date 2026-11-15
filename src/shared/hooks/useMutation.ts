import { useCallback, useState } from "react";

import { errorMessage } from "@/shared/lib/errors";

/**
 * Wraps an async service call with pending and error state. `mutate` resolves to
 * `{ ok: true, value }` or `{ ok: false }`; the message is in `error`.
 */
export function useMutation<A extends unknown[], R>(action: (...args: A) => Promise<R>) {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const mutate = useCallback(
    async (...args: A): Promise<{ ok: true; value: R } | { ok: false }> => {
      setPending(true);
      setError(null);
      try {
        const value = await action(...args);
        return { ok: true, value };
      } catch (caught) {
        setError(errorMessage(caught));
        if (__DEV__) console.warn("mutation failed", caught);
        return { ok: false };
      } finally {
        setPending(false);
      }
    },
    [action],
  );

  return { mutate, pending, error, setError };
}
