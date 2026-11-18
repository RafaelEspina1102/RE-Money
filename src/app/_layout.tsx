import { DarkTheme, DefaultTheme, Stack, ThemeProvider } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { GestureHandlerRootView } from "react-native-gesture-handler";

import { DatabaseProvider } from "@/providers/DatabaseProvider";
import { PeriodProvider } from "@/providers/PeriodProvider";
import { UndoBar } from "@/features/trash/components/UndoBar";
import { RecurrenceRunner } from "@/providers/RecurrenceRunner";
import { TrashPurger } from "@/providers/TrashPurger";
import { SettingsProvider } from "@/providers/SettingsProvider";
import { useAppTheme } from "@/shared/theme/theme";

export { AppErrorBoundary as ErrorBoundary } from "@/shared/components/ErrorFallback";

const CARD_OPTIONS = {
  presentation: "transparentModal",
  animation: "fade",
  contentStyle: { backgroundColor: "transparent" },
} as const;

const CARD_ROUTES = [
  "account",
  "category",
  "record",
  "debt",
  "credit",
  "payment",
  "debt-detail",
  "savings-goal",
  "savings-transfer",
  "savings-detail",
  "budget-limit",
  "budget-copy",
  "category-overview",
  "reset",
  "exchange-rate",
];

function RootStack() {
  const { colors, dark } = useAppTheme();
  const base = dark ? DarkTheme : DefaultTheme;
  const navigationTheme = {
    ...base,
    colors: {
      ...base.colors,
      primary: colors.primary,
      background: colors.background,
      card: colors.surface,
      text: colors.text,
      border: colors.border,
    },
  };
  return (
    <ThemeProvider value={navigationTheme}>
      <StatusBar style={dark ? "light" : "dark"} />
      <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.background } }}>
        <Stack.Screen name="index" />
        <Stack.Screen name="(drawer)" />
        <Stack.Screen
          name="update-history"
          options={{
            headerShown: true,
            title: "Update history",
            headerStyle: { backgroundColor: colors.surface },
            headerTintColor: colors.text,
          }}
        />
        <Stack.Screen
          name="(modals)/transaction"
          options={{ presentation: "fullScreenModal", animation: "slide_from_bottom" }}
        />
        <Stack.Screen
          name="(modals)/recurrence"
          options={{ presentation: "fullScreenModal", animation: "slide_from_bottom" }}
        />
        {CARD_ROUTES.map((name) => (
          <Stack.Screen key={name} name={`(modals)/${name}`} options={CARD_OPTIONS} />
        ))}
      </Stack>
    </ThemeProvider>
  );
}

/** Composition root: database → settings (+theme) → period → router (architecture §5.5). */
export default function RootLayout() {
  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <DatabaseProvider>
        <SettingsProvider>
          <PeriodProvider>
            <RecurrenceRunner />
            <TrashPurger />
            <RootStack />
            <UndoBar />
          </PeriodProvider>
        </SettingsProvider>
      </DatabaseProvider>
    </GestureHandlerRootView>
  );
}
