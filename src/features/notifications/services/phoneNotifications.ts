import * as Notifications from "expo-notifications";
import { AndroidImportance } from "expo-notifications";
import { Platform } from "react-native";

import { getSettings } from "../../settings/services/settingsService";
import { getPushPlan, type PushItem, savePushLog } from "./reminderService";

/**
 * Local phone notifications for reminders (expo-notifications). Everything is
 * scheduled on the device; no push server, token or network is used.
 */

const CHANNEL_ID = "reminders";
/** Where a tapped notification opens. */
export const NOTIFICATION_URL = "/notifications";

export type PhonePermission = "granted" | "denied" | "undetermined" | "unavailable";

const supported = Platform.OS === "android" || Platform.OS === "ios";

let configured = false;
/** Signature of what is currently scheduled, to skip needless reschedules. */
let lastScheduled: string | null = null;
let running: Promise<void> | null = null;
let rerun = false;

async function configure(): Promise<void> {
  if (configured) return;
  configured = true;
  Notifications.setNotificationHandler({
    handleNotification: async () => ({
      shouldShowBanner: true,
      shouldShowList: true,
      shouldPlaySound: false,
      shouldSetBadge: false,
    }),
  });
  if (Platform.OS === "android") {
    await Notifications.setNotificationChannelAsync(CHANNEL_ID, {
      name: "Deadline reminders",
      description: "Debts, credits, savings goals and recurrences that are coming up.",
      importance: AndroidImportance.DEFAULT,
    });
  }
}

export async function getPhonePermission(): Promise<PhonePermission> {
  if (!supported) return "unavailable";
  try {
    const { status } = await Notifications.getPermissionsAsync();
    return status === "granted" ? "granted" : status === "denied" ? "denied" : "undetermined";
  } catch {
    return "unavailable";
  }
}

/** Shows Android's "Allow notifications?" prompt if it may still be shown. */
export async function requestPhonePermission(): Promise<PhonePermission> {
  if (!supported) return "unavailable";
  try {
    await configure(); // Android 13 needs a channel before it shows the prompt.
    const current = await Notifications.getPermissionsAsync();
    if (current.status === "granted") return "granted";
    if (!current.canAskAgain) return "denied";
    const { status } = await Notifications.requestPermissionsAsync();
    return status === "granted" ? "granted" : status === "denied" ? "denied" : "undetermined";
  } catch {
    return "unavailable";
  }
}

function content(item: PushItem): Notifications.NotificationContentInput {
  return { title: item.title, body: item.body, data: { url: NOTIFICATION_URL } };
}

async function syncOnce(askPermission: boolean): Promise<void> {
  await configure();
  if (!getSettings().reminders.phone) {
    if (lastScheduled !== "") await Notifications.cancelAllScheduledNotificationsAsync();
    lastScheduled = "";
    return;
  }
  const permission = askPermission ? await requestPhonePermission() : await getPhonePermission();
  if (permission !== "granted") return;

  const now = Date.now();
  const plan = getPushPlan(now);
  for (const item of plan.showNow) {
    await Notifications.scheduleNotificationAsync({
      identifier: item.key,
      content: content(item),
      trigger: { channelId: CHANNEL_ID },
    });
  }
  const signature = JSON.stringify(plan.schedule);
  if (signature !== lastScheduled) {
    await Notifications.cancelAllScheduledNotificationsAsync();
    for (const item of plan.schedule) {
      await Notifications.scheduleNotificationAsync({
        identifier: item.key,
        content: content(item),
        trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: item.at, channelId: CHANNEL_ID },
      });
    }
    lastScheduled = signature;
  }
  await savePushLog(
    plan.showNow.map((item) => item.key),
    plan.schedule,
    now,
  );
}

/**
 * Brings the phone's scheduled reminders in line with the data and settings.
 * Calls are serialized; a call made while one is running runs once more after it.
 * `askPermission` shows the Android prompt if it hasn't been answered.
 */
export function syncPhoneReminders(options: { askPermission?: boolean } = {}): Promise<void> {
  if (!supported) return Promise.resolve();
  if (running) {
    rerun = true;
    return running;
  }
  running = (async () => {
    try {
      do {
        rerun = false;
        await syncOnce(options.askPermission ?? false);
      } while (rerun);
    } finally {
      running = null;
    }
  })();
  return running;
}
