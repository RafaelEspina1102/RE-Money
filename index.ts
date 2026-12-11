// App entry (package.json "main"). Registers the home-screen widget's background task and
// setup screen, then the app through Expo Router (which must be imported last).
import { registerWidgetConfigurationScreen, registerWidgetTaskHandler } from "react-native-android-widget";

import { WidgetSetupScreen } from "@/features/widgets/components/WidgetSetupScreen";
import { widgetTaskHandler } from "@/features/widgets/widgetTaskHandler";

import "expo-router/entry";

registerWidgetTaskHandler(widgetTaskHandler);
registerWidgetConfigurationScreen(WidgetSetupScreen);
