import { View } from "react-native";

import { radius, useAppTheme } from "@/shared/theme/theme";

/** `ratio` is clamped to 0..1; `over` paints it in the expense colour. */
export function ProgressBar({
  ratio,
  color,
  over = false,
  height = 8,
  label,
}: {
  ratio: number;
  color?: string;
  over?: boolean;
  height?: number;
  label?: string;
}) {
  const { colors } = useAppTheme();
  const clamped = Number.isFinite(ratio) ? Math.max(0, Math.min(ratio, 1)) : 1;
  return (
    <View
      accessibilityRole="progressbar"
      accessibilityLabel={label}
      accessibilityValue={{ min: 0, max: 100, now: Math.round(clamped * 100) }}
      style={{ height, borderRadius: radius.pill, backgroundColor: colors.surfaceAlt, overflow: "hidden" }}
    >
      <View
        style={{
          width: `${clamped * 100}%`,
          height: "100%",
          borderRadius: radius.pill,
          backgroundColor: over ? colors.expense : (color ?? colors.primary),
        }}
      />
    </View>
  );
}
