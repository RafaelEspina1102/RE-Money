"use no memo";

import type { WidgetTaskHandlerProps } from "react-native-android-widget";

import { initializeDatabase } from "@/db/client";

import { renderBalanceWidget } from "./renderWidget";
import { BALANCE_WIDGET, REVEAL_SECONDS, WIDGET_ACTIONS } from "./services/widgetService";

/**
 * Runs in the background (headless JS) when Android adds, refreshes (hourly) or resizes a
 * widget, or a Show/Hide button on it is tapped, even when the app is closed. The app itself
 * refreshes widgets after every change (`WidgetUpdater`). + Expense (a deep link) and the
 * rest of the widget (opens the app) need no code here.
 *
 * Show draws the amounts, waits `REVEAL_SECONDS`, then draws the widget hidden again. Each
 * task may run 30 s. If Android stops it early, the next redraw (any change in the app, the
 * app coming to the front, or the hourly refresh) hides them, because every normal redraw
 * follows the widget's setting.
 */
export async function widgetTaskHandler({ widgetInfo, widgetAction, clickAction, renderWidget }: WidgetTaskHandlerProps) {
  if (widgetInfo.widgetName !== BALANCE_WIDGET) return;
  if (widgetAction === "WIDGET_DELETED") return;
  try {
    // Shared with the app if it is open; otherwise runs PRAGMAs and pending migrations first.
    await initializeDatabase();
    if (widgetAction === "WIDGET_CLICK" && clickAction === WIDGET_ACTIONS.reveal) {
      renderWidget(renderBalanceWidget(widgetInfo, true));
      await new Promise((resolve) => setTimeout(resolve, REVEAL_SECONDS * 1000));
    }
    renderWidget(renderBalanceWidget(widgetInfo));
  } catch (error) {
    if (__DEV__) console.warn("Widget update failed", error);
  }
}
