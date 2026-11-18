import * as Notifications from "expo-notifications";
import { router } from "expo-router";
import { useEffect } from "react";

import { NOTIFICATION_URL } from "../services/phoneNotifications";

/**
 * Opens Notifications when a reminder notification is tapped (also when the tap
 * launched the app). Must render inside the navigator. Renders nothing.
 */
export function NotificationTapHandler() {
  const response = Notifications.useLastNotificationResponse();
  useEffect(() => {
    if (!response || response.actionIdentifier !== Notifications.DEFAULT_ACTION_IDENTIFIER) return;
    if (response.notification.request.content.data?.url !== NOTIFICATION_URL) return;
    router.navigate(NOTIFICATION_URL);
    Notifications.clearLastNotificationResponse();
  }, [response]);
  return null;
}
