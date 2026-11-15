import type { ReactNode } from "react";
import { View } from "react-native";

import { useAppTheme } from "@/shared/theme/theme";

export function Screen({ children }: { children: ReactNode }) {
  const { colors } = useAppTheme();
  return <View style={{ flex: 1, backgroundColor: colors.background }}>{children}</View>;
}
