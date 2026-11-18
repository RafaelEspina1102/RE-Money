import { useCallback, useEffect, useState } from "react";
import { AppState } from "react-native";

import { useLiveData } from "@/shared/hooks/useLiveData";
import { useMutation } from "@/shared/hooks/useMutation";
import { useToday } from "@/shared/hooks/useToday";

import { updateReminderSettings } from "../../settings/services/settingsService";
import {
  getPhonePermission,
  type PhonePermission,
  requestPhonePermission,
  syncPhoneReminders,
} from "../services/phoneNotifications";
import { getReminders, getUnreadReminderCount, markRemindersSeen } from "../services/reminderService";

export function useReminders() {
  const today = useToday();
  return useLiveData(() => getReminders(today), [today]);
}

export function useUnreadReminderCount(): number {
  const today = useToday();
  return useLiveData(() => getUnreadReminderCount(today), [today]).data ?? 0;
}

export const useMarkRemindersSeen = () => useMutation(markRemindersSeen);

export function useUpdateReminderSettings() {
  return useMutation(async (...args: Parameters<typeof updateReminderSettings>) => {
    await updateReminderSettings(...args);
    await syncPhoneReminders({ askPermission: args[0].phone === true });
  });
}

/** Android notification permission, re-checked when the app returns to the foreground. */
export function usePhonePermission() {
  const [permission, setPermission] = useState<PhonePermission | null>(null);
  const refresh = useCallback(() => {
    void getPhonePermission().then(setPermission);
  }, []);
  useEffect(() => {
    refresh();
    const subscription = AppState.addEventListener("change", (state) => {
      if (state === "active") refresh();
    });
    return () => subscription.remove();
  }, [refresh]);
  const request = useCallback(async () => {
    const result = await requestPhonePermission();
    setPermission(result);
    if (result === "granted") await syncPhoneReminders();
    return result;
  }, []);
  return { permission, request };
}
