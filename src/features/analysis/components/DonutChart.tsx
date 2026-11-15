import { StyleSheet, Text, View } from "react-native";
import Svg, { Circle, G } from "react-native-svg";

import { useFormatMoney } from "@/shared/components/MoneyText";
import { font, useAppTheme } from "@/shared/theme/theme";

export interface DonutSlice {
  key: string | number;
  value: number;
  color: string;
  label: string;
  percent: number;
}

/** Donut drawn with dashed circle strokes; no chart library (ADR-011). */
export function DonutChart({ slices, total, caption, size = 200 }: { slices: DonutSlice[]; total: number; caption: string; size?: number }) {
  const { colors } = useAppTheme();
  const formatMoney = useFormatMoney();
  const stroke = 28;
  const radius = (size - stroke) / 2;
  const circumference = 2 * Math.PI * radius;
  let offset = 0;
  const summary = slices.map((slice) => `${slice.label} ${slice.percent}%`).join(", ");
  return (
    <View
      style={styles.wrap}
      accessible
      accessibilityRole="image"
      accessibilityLabel={`${caption} ${formatMoney(total)}. ${summary}`}
    >
      <Svg width={size} height={size}>
        <G rotation={-90} origin={`${size / 2}, ${size / 2}`}>
          <Circle cx={size / 2} cy={size / 2} r={radius} stroke={colors.surfaceAlt} strokeWidth={stroke} fill="none" />
          {total > 0
            ? slices.map((slice) => {
                const length = (slice.value / total) * circumference;
                const dash = `${Math.max(length - (slices.length > 1 ? 2 : 0), 0)} ${circumference}`;
                const element = (
                  <Circle
                    key={slice.key}
                    cx={size / 2}
                    cy={size / 2}
                    r={radius}
                    stroke={slice.color}
                    strokeWidth={stroke}
                    strokeDasharray={dash}
                    strokeDashoffset={-offset}
                    fill="none"
                  />
                );
                offset += length;
                return element;
              })
            : null}
        </G>
      </Svg>
      <View style={[StyleSheet.absoluteFill, styles.center]} pointerEvents="none">
        <Text style={{ color: colors.textMuted, fontSize: font.small, fontWeight: "700" }}>{caption}</Text>
        <Text style={{ color: colors.text, fontSize: font.title, fontWeight: "800" }}>{formatMoney(total)}</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { alignSelf: "center" },
  center: { alignItems: "center", justifyContent: "center" },
});
