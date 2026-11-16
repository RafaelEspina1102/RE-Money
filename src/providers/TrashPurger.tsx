import { useEffect } from "react";
import { AppState } from "react-native";

import { purgeExpiredTrash } from "@/features/trash/services/trashService";

/** Permanently removes bin items older than 2 days, on app open and on returning to the app. */
export function TrashPurger() {
  useEffect(() => {
    const run = () => {
      purgeExpiredTrash().catch((error: unknown) => {
        if (__DEV__) console.warn("Bin purge failed", error);
      });
    };
    run();
    const subscription = AppState.addEventListener("change", (state) => {
      if (state === "active") run();
    });
    return () => subscription.remove();
  }, []);
  return null;
}
