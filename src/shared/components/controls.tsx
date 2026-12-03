import { ChevronDown } from "lucide-react-native";
import { type ReactNode, useState } from "react";
import {
  ActivityIndicator,
  Pressable,
  type StyleProp,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  type TextInputProps,
  View,
  type ViewStyle,
} from "react-native";

import { font, radius, spacing, useAppTheme } from "@/shared/theme/theme";

type ButtonVariant = "primary" | "secondary" | "danger" | "ghost";

export function Button({
  label,
  onPress,
  variant = "primary",
  disabled,
  loading,
  icon,
  style,
}: {
  label: string;
  onPress: () => void;
  variant?: ButtonVariant;
  disabled?: boolean;
  loading?: boolean;
  icon?: ReactNode;
  style?: StyleProp<ViewStyle>;
}) {
  const { colors } = useAppTheme();
  const background =
    variant === "primary"
      ? colors.primary
      : variant === "danger"
        ? colors.expense
        : variant === "secondary"
          ? colors.surfaceAlt
          : "transparent";
  const foreground =
    variant === "primary" ? colors.onPrimary : variant === "danger" ? "#FFFFFF" : variant === "ghost" ? colors.primary : colors.text;
  const inactive = disabled || loading;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled: !!inactive, busy: !!loading }}
      disabled={inactive}
      onPress={onPress}
      style={({ pressed }) => [
        styles.button,
        { backgroundColor: background, opacity: inactive ? 0.5 : pressed ? 0.8 : 1 },
        style,
      ]}
    >
      {loading ? <ActivityIndicator color={foreground} size="small" /> : icon}
      <Text style={[styles.buttonText, { color: foreground }]}>{label}</Text>
    </Pressable>
  );
}

export function TextField({
  label,
  error,
  style,
  ...props
}: TextInputProps & { label: string; error?: string | null }) {
  const { colors } = useAppTheme();
  return (
    <View style={styles.field}>
      <Text style={[styles.fieldLabel, { color: colors.textMuted }]}>{label}</Text>
      <TextInput
        placeholderTextColor={colors.textMuted}
        accessibilityLabel={label}
        {...props}
        style={[
          styles.input,
          { color: colors.text, backgroundColor: colors.surfaceAlt, borderColor: error ? colors.expense : colors.border },
          style,
        ]}
      />
      {error ? <Text style={[styles.error, { color: colors.expense }]}>{error}</Text> : null}
    </View>
  );
}

export function SegmentedControl<T extends string>({
  options,
  value,
  onChange,
  disabled,
}: {
  options: { value: T; label: string }[];
  value: T;
  onChange: (value: T) => void;
  disabled?: boolean;
}) {
  const { colors } = useAppTheme();
  return (
    <View style={[styles.segment, { backgroundColor: colors.surfaceAlt }]} accessibilityRole="tablist">
      {options.map((option) => {
        const selected = option.value === value;
        return (
          <Pressable
            key={option.value}
            accessibilityRole="tab"
            accessibilityState={{ selected, disabled }}
            disabled={disabled}
            onPress={() => onChange(option.value)}
            style={[styles.segmentItem, selected && { backgroundColor: colors.surface }]}
          >
            <Text
              style={[
                styles.segmentText,
                { color: selected ? colors.primary : colors.textMuted, opacity: disabled && !selected ? 0.5 : 1 },
              ]}
            >
              {option.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

export function SwitchRow({
  label,
  description,
  value,
  onChange,
}: {
  label: string;
  description?: string;
  value: boolean;
  onChange: (value: boolean) => void;
}) {
  const { colors } = useAppTheme();
  return (
    <View style={styles.switchRow}>
      <View style={{ flex: 1 }}>
        <Text style={{ color: colors.text, fontSize: font.body }}>{label}</Text>
        {description ? <Text style={{ color: colors.textMuted, fontSize: font.small }}>{description}</Text> : null}
      </View>
      <Switch value={value} onValueChange={onChange} accessibilityLabel={label} />
    </View>
  );
}

export function SectionHeader({ title, right }: { title: string; right?: ReactNode }) {
  const { colors } = useAppTheme();
  return (
    <View style={styles.sectionHeader}>
      <Text style={[styles.sectionTitle, { color: colors.textMuted }]} accessibilityRole="header">
        {title.toUpperCase()}
      </Text>
      {right}
    </View>
  );
}

/**
 * A titled section that starts collapsed; tap the header to show its content.
 * Used by Settings so the page isn't overwhelming.
 */
export function CollapsibleSection({
  title,
  summary,
  icon,
  defaultOpen = false,
  children,
}: {
  title: string;
  /** One line under the title saying what's inside. */
  summary?: string;
  icon?: ReactNode;
  defaultOpen?: boolean;
  children: ReactNode;
}) {
  const { colors } = useAppTheme();
  const [open, setOpen] = useState(defaultOpen);
  return (
    <View style={styles.collapsible}>
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        accessibilityHint={open ? "Collapses this section" : "Expands this section"}
        onPress={() => setOpen(!open)}
        style={({ pressed }) => [
          styles.collapsibleHeader,
          { backgroundColor: pressed ? colors.surfaceAlt : colors.surface, borderColor: colors.border },
        ]}
      >
        {icon}
        <View style={{ flex: 1, gap: 2 }}>
          <Text style={{ color: colors.text, fontSize: font.body, fontWeight: "700" }} accessibilityRole="header">
            {title}
          </Text>
          {summary ? <Text style={{ color: colors.textMuted, fontSize: font.small }}>{summary}</Text> : null}
        </View>
        <ChevronDown size={20} color={colors.textMuted} style={{ transform: [{ rotate: open ? "180deg" : "0deg" }] }} />
      </Pressable>
      {open ? <View style={styles.collapsibleBody}>{children}</View> : null}
    </View>
  );
}

export function Card({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  const { colors } = useAppTheme();
  return (
    <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }, style]}>
      {children}
    </View>
  );
}

export function EmptyState({
  title,
  message,
  action,
}: {
  title: string;
  message?: string;
  action?: ReactNode;
}) {
  const { colors } = useAppTheme();
  return (
    <View style={styles.empty}>
      <Text style={[styles.emptyTitle, { color: colors.text }]}>{title}</Text>
      {message ? <Text style={[styles.emptyMessage, { color: colors.textMuted }]}>{message}</Text> : null}
      {action}
    </View>
  );
}

export function ErrorText({ message }: { message?: string | null }) {
  const { colors } = useAppTheme();
  if (!message) return null;
  return (
    <Text accessibilityLiveRegion="polite" style={[styles.error, { color: colors.expense }]}>
      {message}
    </Text>
  );
}

export function Muted({ children, style }: { children: ReactNode; style?: StyleProp<import("react-native").TextStyle> }) {
  const { colors } = useAppTheme();
  return <Text style={[{ color: colors.textMuted, fontSize: font.small }, style]}>{children}</Text>;
}

export const styles = StyleSheet.create({
  button: {
    minHeight: 48,
    borderRadius: radius.pill,
    paddingHorizontal: spacing.xl,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: spacing.sm,
  },
  buttonText: { fontSize: font.body, fontWeight: "700" },
  field: { gap: spacing.xs },
  fieldLabel: { fontSize: font.small, fontWeight: "600" },
  input: {
    minHeight: 48,
    borderRadius: radius.md,
    borderWidth: 1,
    paddingHorizontal: spacing.md,
    fontSize: font.body,
  },
  error: { fontSize: font.small, fontWeight: "600" },
  segment: { flexDirection: "row", borderRadius: radius.pill, padding: 3 },
  segmentItem: { flex: 1, minHeight: 40, borderRadius: radius.pill, alignItems: "center", justifyContent: "center" },
  segmentText: { fontSize: 14, fontWeight: "700", textAlign: "center" },
  switchRow: { flexDirection: "row", alignItems: "center", gap: spacing.md, minHeight: 48 },
  sectionHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.lg,
    paddingBottom: spacing.sm,
  },
  sectionTitle: { fontSize: 12, fontWeight: "800", letterSpacing: 0.8 },
  card: { borderRadius: radius.lg, borderWidth: StyleSheet.hairlineWidth, padding: spacing.lg },
  collapsible: { marginTop: spacing.md },
  collapsibleHeader: {
    marginHorizontal: spacing.lg,
    minHeight: 60,
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm,
    borderRadius: radius.lg,
    borderWidth: StyleSheet.hairlineWidth,
  },
  collapsibleBody: { paddingTop: spacing.sm },
  empty: { alignItems: "center", padding: spacing.xxl, gap: spacing.sm },
  emptyTitle: { fontSize: font.title, fontWeight: "700", textAlign: "center" },
  emptyMessage: { fontSize: font.body, textAlign: "center" },
});
