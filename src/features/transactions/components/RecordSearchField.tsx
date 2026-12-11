import { Search, X } from "lucide-react-native";
import { useEffect, useRef, useState } from "react";
import { Pressable, StyleSheet, TextInput, View } from "react-native";

import { font, radius, spacing, useAppTheme } from "@/shared/theme/theme";

/** Waits this long after the last key before searching. */
const DEBOUNCE_MS = 250;

/**
 * Records search box. Reports the trimmed text 250 ms after typing stops;
 * ✕ closes the search and goes back to the month view.
 */
export function RecordSearchField({ initialQuery, onQuery, onClose }: {
  initialQuery: string;
  onQuery: (query: string) => void;
  onClose: () => void;
}) {
  const { colors } = useAppTheme();
  const [text, setText] = useState(initialQuery);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current);
    },
    [],
  );

  const change = (next: string) => {
    setText(next);
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => onQuery(next.trim()), DEBOUNCE_MS);
  };

  return (
    <View style={styles.bar}>
      <View style={[styles.field, { backgroundColor: colors.surfaceAlt }]}>
        <Search size={16} color={colors.textMuted} />
        <TextInput
          autoFocus
          value={text}
          onChangeText={change}
          onSubmitEditing={() => {
            if (timer.current) clearTimeout(timer.current);
            onQuery(text.trim());
          }}
          placeholder="Note, category, account, amount, date…"
          placeholderTextColor={colors.textMuted}
          accessibilityLabel="Search all records"
          returnKeyType="search"
          autoCorrect={false}
          style={[styles.input, { color: colors.text }]}
        />
      </View>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Close search"
        hitSlop={8}
        onPress={() => {
          if (timer.current) clearTimeout(timer.current);
          onClose();
        }}
        style={[styles.round, { backgroundColor: colors.surfaceAlt }]}
      >
        <X size={16} color={colors.text} />
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
    paddingHorizontal: spacing.lg,
    paddingBottom: spacing.sm,
  },
  field: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
    minHeight: 40,
    paddingHorizontal: spacing.md,
    borderRadius: radius.pill,
  },
  input: { flex: 1, fontSize: font.body, paddingVertical: 0 },
  round: { width: 36, height: 36, borderRadius: 18, alignItems: "center", justifyContent: "center" },
});
