import { useCallback, useEffect, useState } from "react";
import { AppState, Platform } from "react-native";
import { getWidgetInfo, requestPinWidget, type WidgetInfo } from "react-native-android-widget";

import { useLiveData } from "@/shared/hooks/useLiveData";
import { useMutation } from "@/shared/hooks/useMutation";

import { renderBalanceWidget } from "../renderWidget";
import { BALANCE_WIDGET, describeWidget, getWidgetConfig, saveWidgetConfig, type WidgetConfig } from "../services/widgetService";

export const useWidgetConfig = (widgetId: number) => useLiveData(() => getWidgetConfig(widgetId), [widgetId]);

/** In-app: save; `WidgetUpdater` then redraws every widget. */
export const useSaveWidgetConfig = () => useMutation(saveWidgetConfig);

async function saveAndRender(info: WidgetInfo, config: WidgetConfig) {
  await saveWidgetConfig(info.widgetId, config);
  return renderBalanceWidget(info);
}

/** Android's widget setup screen: save, then return the new image to hand back to the launcher. */
export const useSaveWidgetSetup = () => useMutation(saveAndRender);

/** Opens the launcher's "Add widget" prompt. Resolves false if the launcher can't do that. */
export const useAddWidget = () =>
  useMutation(async () => (Platform.OS === "android" ? requestPinWidget({ widgetName: BALANCE_WIDGET }) : false));

/** Balance widgets on the home screen, with what each shows. Re-checked when the app comes back to the front. */
export function usePlacedWidgets() {
  const [ids, setIds] = useState<number[] | null>(() => (Platform.OS === "android" ? null : []));
  const refresh = useCallback(() => {
    if (Platform.OS !== "android") return;
    getWidgetInfo(BALANCE_WIDGET).then(
      (list) => setIds(list.map((info) => info.widgetId)),
      () => setIds([]),
    );
  }, []);
  useEffect(() => {
    refresh();
    const subscription = AppState.addEventListener("change", (state) => {
      if (state === "active") refresh();
    });
    return () => subscription.remove();
  }, [refresh]);
  const labels = useLiveData(() => (ids ?? []).map((id) => ({ id, label: describeWidget(id) })), [ids]);
  return { widgets: labels.data ?? [], loading: ids === null };
}
