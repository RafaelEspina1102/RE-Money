import { useEffect } from "react";
import { AppState } from "react-native";

import { prepareDebtExtras } from "@/features/debts/services/debtExtraService";
import { purgeExpiredTrash } from "@/features/trash/services/trashService";
import { onReload } from "@/shared/lib/reload";

/**
 * Permanently removes bin items older than 2 days, on app open and on returning to the app.
 * Also, once on app open, gives debts overpaid before 2026-12-03 their categories for the extra.
 */
export function TrashPurger() {
  useEffect(() => {
    const run = () => {
      purgeExpiredTrash().catch((error: unknown) => {
        if (__DEV__) console.warn("Bin purge failed", error);
      });
    };
    run();
    prepareDebtExtras().catch((error: unknown) => {
      if (__DEV__) console.warn("Preparing debt extras failed", error);
    });
    const subscription = AppState.addEventListener("change", (state) => {
      if (state === "active") run();
    });
    const offReload = onReload((target) =>
      target === "recently-deleted" || target === "everything" ? purgeExpiredTrash() : undefined,
    );
    return () => {
      subscription.remove();
      offReload();
    };
  }, []);
  return null;
}
