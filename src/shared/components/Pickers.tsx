import { Check, ChevronDown } from "lucide-react-native";
import { type ReactNode, useState } from "react";
import { FlatList, Modal, Pressable, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { font, radius, spacing, SWATCHES, useAppTheme } from "@/shared/theme/theme";

import { AppIcon, IconBadge } from "./AppIcon";

export interface SelectOption<T> {
  value: T;
  label: string;
  description?: string;
  icon?: string;
  color?: string;
  indent?: boolean;
}

/**
 * A field that opens a bottom sheet list. Used for account, category, parent
 * and month pickers.
 */
export function SelectField<T extends string | number>({
  label,
  value,
  options,
  onChange,
  placeholder = "Select",
  emptyMessage = "Nothing to choose yet.",
  emptyAction,
  error,
  allowClear,
}: {
  label: string;
  value: T | null;
  options: SelectOption<T>[];
  onChange: (value: T | null) => void;
  placeholder?: string;
  emptyMessage?: string;
  emptyAction?: ReactNode;
  error?: string | null;
  allowClear?: string;
}) {
  const { colors } = useAppTheme();
  const insets = useSafeAreaInsets();
  const [open, setOpen] = useState(false);
  const selected = options.find((option) => option.value === value);
  return (
    <View style={styles.field}>
      <Text style={[styles.label, { color: colors.textMuted }]}>{label}</Text>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${label}: ${selected?.label ?? placeholder}`}
        onPress={() => setOpen(true)}
        style={[
          styles.trigger,
          { backgroundColor: colors.surfaceAlt, borderColor: error ? colors.expense : colors.border },
        ]}
      >
        {selected?.icon ? <IconBadge name={selected.icon} color={selected.color ?? colors.neutral} size={28} /> : null}
        <Text
          numberOfLines={1}
          style={[styles.triggerText, { color: selected ? colors.text : colors.textMuted }]}
        >
          {selected ? selected.label : placeholder}
        </Text>
        <ChevronDown size={18} color={colors.textMuted} />
      </Pressable>
      {error ? <Text style={[styles.error, { color: colors.expense }]}>{error}</Text> : null}
      <Modal visible={open} transparent animationType="slide" onRequestClose={() => setOpen(false)}>
        <Pressable style={[styles.backdrop, { backgroundColor: colors.overlay }]} onPress={() => setOpen(false)} />
        <View style={[styles.sheet, { backgroundColor: colors.surface, paddingBottom: insets.bottom + spacing.md }]}>
          <Text style={[styles.sheetTitle, { color: colors.text }]}>{label}</Text>
          {options.length === 0 ? (
            <View style={styles.empty}>
              <Text style={{ color: colors.textMuted, textAlign: "center" }}>{emptyMessage}</Text>
              <Pressable onPress={() => setOpen(false)}>{emptyAction}</Pressable>
            </View>
          ) : (
            <FlatList
              data={allowClear ? [{ value: null, label: allowClear } as SelectOption<T | null>, ...options] : options}
              keyExtractor={(item) => String(item.value)}
              renderItem={({ item }) => {
                const active = item.value === value;
                return (
                  <Pressable
                    accessibilityRole="button"
                    accessibilityState={{ selected: active }}
                    onPress={() => {
                      onChange(item.value as T | null);
                      setOpen(false);
                    }}
                    style={[styles.option, item.indent && styles.indent]}
                  >
                    {item.icon ? <IconBadge name={item.icon} color={item.color ?? colors.neutral} size={32} /> : null}
                    <View style={{ flex: 1 }}>
                      <Text style={{ color: colors.text, fontSize: font.body }}>{item.label}</Text>
                      {item.description ? (
                        <Text style={{ color: colors.textMuted, fontSize: font.small }}>{item.description}</Text>
                      ) : null}
                    </View>
                    {active ? <Check size={20} color={colors.primary} /> : null}
                  </Pressable>
                );
              }}
            />
          )}
        </View>
      </Modal>
    </View>
  );
}

export function IconPicker({
  icons,
  value,
  color,
  onChange,
}: {
  icons: string[];
  value: string;
  color: string;
  onChange: (icon: string) => void;
}) {
  const { colors } = useAppTheme();
  return (
    <View style={styles.field}>
      <Text style={[styles.label, { color: colors.textMuted }]}>Icon</Text>
      <View style={styles.grid}>
        {icons.map((icon) => {
          const selected = icon === value;
          return (
            <Pressable
              key={icon}
              accessibilityRole="button"
              accessibilityLabel={`Icon ${icon}`}
              accessibilityState={{ selected }}
              onPress={() => onChange(icon)}
              style={[
                styles.iconCell,
                { backgroundColor: selected ? color : colors.surfaceAlt },
              ]}
            >
              <AppIcon name={icon} size={20} color={selected ? "#FFFFFF" : colors.text} />
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

export interface MultiSelectSection<T> {
  title: string;
  options: SelectOption<T>[];
}

/**
 * Bottom sheet with tick boxes, used by the Records and Accounts filters.
 * Changes apply as they are ticked; `onToggle` decides what a tap selects.
 */
export function MultiSelectSheet<T extends string | number>({
  visible,
  title,
  hint,
  sections,
  selected,
  onToggle,
  onClear,
  onClose,
}: {
  visible: boolean;
  title: string;
  hint?: string;
  sections: MultiSelectSection<T>[];
  selected: readonly T[];
  onToggle: (value: T) => void;
  onClear: () => void;
  onClose: () => void;
}) {
  const { colors } = useAppTheme();
  const insets = useSafeAreaInsets();
  const rows: ({ kind: "header"; title: string } | { kind: "option"; option: SelectOption<T> })[] = sections
    .filter((section) => section.options.length > 0)
    .flatMap((section) => [
      { kind: "header" as const, title: section.title },
      ...section.options.map((option) => ({ kind: "option" as const, option })),
    ]);
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <Pressable style={[styles.backdrop, { backgroundColor: colors.overlay }]} onPress={onClose} />
      <View style={[styles.sheet, styles.tallSheet, { backgroundColor: colors.surface, paddingBottom: insets.bottom + spacing.md }]}>
        <Text style={[styles.sheetTitle, { color: colors.text }]}>{title}</Text>
        {hint ? <Text style={[styles.sheetHint, { color: colors.textMuted }]}>{hint}</Text> : null}
        <FlatList
          data={rows}
          keyExtractor={(row) => (row.kind === "header" ? `h:${row.title}` : `o:${String(row.option.value)}`)}
          renderItem={({ item }) => {
            if (item.kind === "header") {
              return <Text style={[styles.groupTitle, { color: colors.textMuted }]}>{item.title.toUpperCase()}</Text>;
            }
            const { option } = item;
            const active = selected.includes(option.value);
            return (
              <Pressable
                accessibilityRole="checkbox"
                accessibilityState={{ checked: active }}
                accessibilityLabel={option.label}
                onPress={() => onToggle(option.value)}
                style={[styles.option, option.indent && styles.indent]}
              >
                {option.icon ? <IconBadge name={option.icon} color={option.color ?? colors.neutral} size={32} /> : null}
                <View style={{ flex: 1 }}>
                  <Text style={{ color: colors.text, fontSize: font.body }}>{option.label}</Text>
                  {option.description ? (
                    <Text style={{ color: colors.textMuted, fontSize: font.small }}>{option.description}</Text>
                  ) : null}
                </View>
                <View
                  style={[
                    styles.checkbox,
                    { borderColor: active ? colors.primary : colors.border, backgroundColor: active ? colors.primary : "transparent" },
                  ]}
                >
                  {active ? <Check size={16} color={colors.onPrimary} /> : null}
                </View>
              </Pressable>
            );
          }}
        />
        <View style={styles.sheetActions}>
          <Pressable accessibilityRole="button" onPress={onClear} style={styles.sheetAction} disabled={selected.length === 0}>
            <Text style={{ color: selected.length ? colors.primary : colors.textMuted, fontWeight: "700", fontSize: font.body }}>
              Clear all
            </Text>
          </Pressable>
          <Pressable
            accessibilityRole="button"
            onPress={onClose}
            style={[styles.sheetAction, { backgroundColor: colors.primary }]}
          >
            <Text style={{ color: colors.onPrimary, fontWeight: "700", fontSize: font.body }}>Done</Text>
          </Pressable>
        </View>
      </View>
    </Modal>
  );
}

export function ColorPicker({ value, onChange }: { value: string; onChange: (color: string) => void }) {
  const { colors } = useAppTheme();
  return (
    <View style={styles.field}>
      <Text style={[styles.label, { color: colors.textMuted }]}>Colour</Text>
      <View style={styles.grid}>
        {SWATCHES.map((swatch) => {
          const selected = swatch === value;
          return (
            <Pressable
              key={swatch}
              accessibilityRole="button"
              accessibilityLabel={`Colour ${swatch}`}
              accessibilityState={{ selected }}
              onPress={() => onChange(swatch)}
              style={[
                styles.swatch,
                { backgroundColor: swatch, borderColor: selected ? colors.text : "transparent" },
              ]}
            >
              {selected ? <Check size={16} color="#FFFFFF" /> : null}
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  field: { gap: spacing.xs },
  label: { fontSize: font.small, fontWeight: "600" },
  trigger: {
    minHeight: 48,
    borderRadius: radius.md,
    borderWidth: 1,
    paddingHorizontal: spacing.md,
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
  },
  triggerText: { flex: 1, fontSize: font.body },
  error: { fontSize: font.small, fontWeight: "600" },
  backdrop: { flex: 1 },
  sheet: {
    maxHeight: "70%",
    borderTopLeftRadius: radius.lg,
    borderTopRightRadius: radius.lg,
    paddingTop: spacing.lg,
  },
  sheetTitle: { fontSize: font.title, fontWeight: "800", paddingHorizontal: spacing.lg, paddingBottom: spacing.sm },
  option: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
    paddingHorizontal: spacing.lg,
    minHeight: 56,
  },
  indent: { paddingLeft: spacing.xxl + spacing.lg },
  tallSheet: { maxHeight: "85%" },
  sheetHint: { fontSize: font.small, paddingHorizontal: spacing.lg, paddingBottom: spacing.sm },
  groupTitle: { fontSize: 12, fontWeight: "800", letterSpacing: 0.8, paddingHorizontal: spacing.lg, paddingTop: spacing.md, paddingBottom: spacing.xs },
  checkbox: { width: 24, height: 24, borderRadius: 6, borderWidth: 2, alignItems: "center", justifyContent: "center" },
  sheetActions: { flexDirection: "row", gap: spacing.sm, paddingHorizontal: spacing.lg, paddingTop: spacing.md },
  sheetAction: { flex: 1, minHeight: 48, borderRadius: radius.pill, alignItems: "center", justifyContent: "center" },
  empty: { padding: spacing.xl, gap: spacing.md, alignItems: "center" },
  grid: { flexDirection: "row", flexWrap: "wrap", gap: spacing.sm },
  iconCell: { width: 44, height: 44, borderRadius: 22, alignItems: "center", justifyContent: "center" },
  swatch: {
    width: 36,
    height: 36,
    borderRadius: 18,
    borderWidth: 3,
    alignItems: "center",
    justifyContent: "center",
  },
});
