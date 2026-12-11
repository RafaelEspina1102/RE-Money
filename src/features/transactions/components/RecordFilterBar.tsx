import { ListFilter, Search, X } from "lucide-react-native";
import { useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";

import { useAccountOptions } from "@/features/accounts/hooks/useAccounts";
import { useCategoryOptions } from "@/features/categories/hooks/useCategories";
import type { CategoryOption } from "@/features/categories/services/categoryService";
import { MultiSelectSheet, type SelectOption } from "@/shared/components/Pickers";
import { font, radius, spacing, useAppTheme } from "@/shared/theme/theme";

import { isFiltered, NO_FILTER, type RecordFilter } from "../services/recordsService";

type FilterKey = `a:${number}` | `c:${number}`;

/** "Cash, PNB" for one or two names, "3 accounts" for more. */
export function summarizeNames(names: string[], noun: string): string | null {
  if (names.length === 0) return null;
  if (names.length <= 2) return names.join(", ");
  return `${names.length} ${noun}`;
}

/** Each parent with the subcategories listed right after it (options come parent-first). */
function childrenByParent(options: CategoryOption[]): Map<number, number[]> {
  const map = new Map<number, number[]>();
  let parent: number | null = null;
  for (const option of options) {
    if (option.depth === 0) {
      parent = option.id;
      map.set(parent, []);
    } else if (parent !== null) {
      map.get(parent)?.push(option.id);
    }
  }
  return map;
}

const toOptions = (options: CategoryOption[]): SelectOption<FilterKey>[] =>
  options.map((option) => ({
    value: `c:${option.id}` as const,
    label: option.name,
    icon: option.icon,
    color: option.color,
    indent: option.depth === 1,
  }));

/**
 * Records tab: filter by any mix of accounts and categories. The header totals
 * follow the filter (see `getPeriodSummary`). `onSearch` adds the search button.
 */
export function RecordFilterBar({
  value,
  onChange,
  onSearch,
}: {
  value: RecordFilter;
  onChange: (filter: RecordFilter) => void;
  onSearch?: () => void;
}) {
  const { colors } = useAppTheme();
  const [open, setOpen] = useState(false);
  const { data: accounts } = useAccountOptions();
  const { data: expense } = useCategoryOptions("expense");
  const { data: income } = useCategoryOptions("income");
  const accountIds = value.accountIds ?? [];
  const categoryIds = value.categoryIds ?? [];

  const allCategories = [...(expense ?? []), ...(income ?? [])];
  const children = new Map([...childrenByParent(expense ?? []), ...childrenByParent(income ?? [])]);
  const selected: FilterKey[] = [
    ...accountIds.map((id) => `a:${id}` as const),
    ...categoryIds.map((id) => `c:${id}` as const),
  ];

  const toggle = (key: FilterKey) => {
    const id = Number(key.slice(2));
    if (key.startsWith("a:")) {
      const next = accountIds.includes(id) ? accountIds.filter((item) => item !== id) : [...accountIds, id];
      onChange({ accountIds: next, categoryIds });
      return;
    }
    // A parent ticks or unticks its subcategories with it; they can then be changed one by one.
    const group = [id, ...(children.get(id) ?? [])];
    const next = categoryIds.includes(id)
      ? categoryIds.filter((item) => !group.includes(item))
      : [...new Set([...categoryIds, ...group])];
    onChange({ accountIds, categoryIds: next });
  };

  const accountNames = (accounts ?? []).filter((account) => accountIds.includes(account.id)).map((account) => account.name);
  const categoryNames = allCategories.filter((category) => categoryIds.includes(category.id)).map((category) => category.name);
  const parts = [summarizeNames(accountNames, "accounts"), summarizeNames(categoryNames, "categories")].filter(Boolean);
  const active = isFiltered(value);

  return (
    <View style={styles.bar}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={active ? `Filter: ${parts.join(" · ")}` : "Filter records"}
        onPress={() => setOpen(true)}
        style={[styles.chip, { backgroundColor: active ? colors.primary : colors.surfaceAlt }]}
      >
        <ListFilter size={16} color={active ? colors.onPrimary : colors.text} />
        <Text numberOfLines={1} style={[styles.chipText, { color: active ? colors.onPrimary : colors.text }]}>
          {active ? parts.join(" · ") : "All accounts and categories"}
        </Text>
      </Pressable>
      {active ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Clear filter"
          hitSlop={8}
          onPress={() => onChange(NO_FILTER)}
          style={[styles.clear, { backgroundColor: colors.surfaceAlt }]}
        >
          <X size={16} color={colors.text} />
        </Pressable>
      ) : null}
      {onSearch ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Search all records"
          hitSlop={8}
          onPress={onSearch}
          style={[styles.clear, { backgroundColor: colors.surfaceAlt }]}
        >
          <Search size={16} color={colors.text} />
        </Pressable>
      ) : null}
      <MultiSelectSheet<FilterKey>
        visible={open}
        title="Filter records"
        hint="Pick any accounts and categories. Expense and Income show only the matching records; Total balance shows the chosen accounts. A category filter hides transfers, debts and savings."
        sections={[
          {
            title: "Accounts",
            options: (accounts ?? []).map((account) => ({
              value: `a:${account.id}` as const,
              label: account.name,
              icon: account.icon,
              color: account.color,
              description: account.kind === "credit" ? "Credit account · not in Total balance" : undefined,
            })),
          },
          { title: "Expense categories", options: toOptions(expense ?? []) },
          { title: "Income categories", options: toOptions(income ?? []) },
        ]}
        selected={selected}
        onToggle={toggle}
        onClear={() => onChange(NO_FILTER)}
        onClose={() => setOpen(false)}
      />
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
  chip: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
    minHeight: 36,
    paddingHorizontal: spacing.md,
    borderRadius: radius.pill,
  },
  chipText: { flex: 1, fontSize: font.small, fontWeight: "700" },
  clear: { width: 36, height: 36, borderRadius: 18, alignItems: "center", justifyContent: "center" },
});
