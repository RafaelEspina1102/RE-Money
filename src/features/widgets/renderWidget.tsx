"use no memo";

import type { WidgetInfo, WidgetRepresentation } from "react-native-android-widget";

import { BalanceWidget } from "./components/BalanceWidget";
import { getBalanceWidgetData } from "./services/widgetService";

/**
 * The image for one placed widget, read fresh from the database. With the app theme on
 * "system", both variants are given so the launcher follows the phone's light/dark mode.
 * `revealed`: show amounts even if the widget hides them (its Show button).
 */
export function renderBalanceWidget(info: WidgetInfo, revealed = false): WidgetRepresentation {
  const data = getBalanceWidgetData(info.widgetId);
  const props = { data, width: info.width, height: info.height, fontScale: info.screenInfo?.fontScale ?? 1, revealed };
  if (data.theme === "light") return <BalanceWidget {...props} dark={false} />;
  if (data.theme === "dark") return <BalanceWidget {...props} dark />;
  return { light: <BalanceWidget {...props} dark={false} />, dark: <BalanceWidget {...props} dark /> };
}
