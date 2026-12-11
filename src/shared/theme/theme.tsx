import { createContext, type ReactNode, use, useMemo } from "react";
import { useColorScheme } from "react-native";

export interface Palette {
  background: string;
  surface: string;
  surfaceAlt: string;
  text: string;
  textMuted: string;
  border: string;
  primary: string;
  onPrimary: string;
  income: string;
  expense: string;
  warning: string;
  neutral: string;
  overlay: string;
}

const light: Palette = {
  background: "#F4F6F9",
  surface: "#FFFFFF",
  surfaceAlt: "#EDF0F4",
  text: "#171A1F",
  textMuted: "#5C6470",
  border: "#DDE1E7",
  primary: "#1E6FD9",
  onPrimary: "#FFFFFF",
  income: "#2E7D32",
  expense: "#C62828",
  warning: "#C25E00",
  neutral: "#546E7A",
  overlay: "rgba(10, 14, 20, 0.5)",
};

const dark: Palette = {
  background: "#0E1116",
  surface: "#191D24",
  surfaceAlt: "#242933",
  text: "#EEF1F5",
  textMuted: "#9EA6B2",
  border: "#2D333D",
  primary: "#5C9DF2",
  onPrimary: "#0B1220",
  income: "#6BC46F",
  expense: "#F06A67",
  warning: "#F0A04B",
  neutral: "#90A4AE",
  overlay: "rgba(0, 0, 0, 0.6)",
};

/** Both palettes, for code that draws outside React's theme context (the home-screen widget). */
export const PALETTES = { light, dark } as const;

export const spacing = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24, xxl: 32 } as const;
export const radius = { sm: 8, md: 12, lg: 16, pill: 999 } as const;
export const font = { small: 12, body: 15, title: 17, large: 22, huge: 30 } as const;

export interface AppTheme {
  dark: boolean;
  colors: Palette;
}

const ThemeContext = createContext<AppTheme>({ dark: false, colors: light });

export function AppThemeProvider({
  preference,
  children,
}: {
  preference: "system" | "light" | "dark";
  children: ReactNode;
}) {
  const system = useColorScheme();
  const isDark = preference === "dark" || (preference === "system" && system === "dark");
  const value = useMemo(() => ({ dark: isDark, colors: isDark ? dark : light }), [isDark]);
  return <ThemeContext value={value}>{children}</ThemeContext>;
}

export function useAppTheme(): AppTheme {
  return use(ThemeContext);
}

/** Palette offered for categories and accounts. */
export const SWATCHES = [
  "#E53935",
  "#D81B60",
  "#8E24AA",
  "#5E35B1",
  "#3949AB",
  "#1E88E5",
  "#039BE5",
  "#00897B",
  "#43A047",
  "#7CB342",
  "#F9A825",
  "#FB8C00",
  "#F4511E",
  "#6D4C41",
  "#607D8B",
] as const;
