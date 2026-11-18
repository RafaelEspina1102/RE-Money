import { useEffect, useState } from "react";
import { AppState } from "react-native";

import { todayLocalDate } from "@/shared/lib/dates";

/**
 * Today's local date (`YYYY-MM-DD`), refreshed at midnight and whenever the app
 * returns to the foreground. Use as a `useLiveData` dependency for date-based reads.
 */
export function useToday(): string {
  const [today, setToday] = useState(() => todayLocalDate());
  useEffect(() => {
    const refresh = () => setToday(todayLocalDate());
    let timer: ReturnType<typeof setTimeout> | undefined;
    const scheduleMidnight = () => {
      const now = new Date();
      const next = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1, 0, 0, 5);
      timer = setTimeout(() => {
        refresh();
        scheduleMidnight();
      }, next.getTime() - now.getTime());
    };
    scheduleMidnight();
    const subscription = AppState.addEventListener("change", (state) => {
      if (state === "active") refresh();
    });
    return () => {
      subscription.remove();
      if (timer) clearTimeout(timer);
    };
  }, []);
  return today;
}
