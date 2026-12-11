import { useState } from "react";
import { Modal, Pressable, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { useAccountOptions } from "@/features/accounts/hooks/useAccounts";
import { useCategoryOptions } from "@/features/categories/hooks/useCategories";
import { useSettings } from "@/providers/SettingsProvider";
import { Button, ErrorText, Muted } from "@/shared/components/controls";
import { DateField } from "@/shared/components/DateTimeField";
import { useFormatMoney } from "@/shared/components/MoneyText";
import { SelectField, type SelectOption } from "@/shared/components/Pickers";
import { formatLocalDate, todayLocalDate } from "@/shared/lib/dates";
import { font, radius, spacing, useAppTheme } from "@/shared/theme/theme";

import type { BulkChange } from "../services/transactionService";

export type BulkEditAction = "category" | "account" | "date";

const TITLES: Record<BulkEditAction, string> = {
  category: "Change category",
  account: "Change account",
  date: "Change date",
};

/**
 * Records selection mode: picks the new category, account or date for every
 * selected record. `onApply` gets the change and a label for the confirmation
 * ("Food", "Cash", "Dec 25, 2026"); the parent confirms and saves.
 */
export function BulkEditSheet({
  action,
  count,
  categoryKind,
  onlyCash,
  busy,
  error,
  onApply,
  onClose,
}: {
  action: BulkEditAction;
  count: number;
  /** The kind shared by every selected record (category change only). */
  categoryKind: "expense" | "income";
  /** An income is selected: it can't go to a credit account. */
  onlyCash: boolean;
  busy: boolean;
  error: string | null;
  onApply: (change: BulkChange, label: string) => void;
  onClose: () => void;
}) {
  const { colors } = useAppTheme();
  const insets = useSafeAreaInsets();
  const { currency } = useSettings();
  const formatMoney = useFormatMoney();
  const { data: categories } = useCategoryOptions(categoryKind);
  const { data: accounts } = useAccountOptions(onlyCash ? "cash" : undefined);
  const [categoryId, setCategoryId] = useState<number | null>(null);
  const [accountId, setAccountId] = useState<number | null>(null);
  const [localDate, setLocalDate] = useState<string | null>(todayLocalDate());

  const categoryOptions: SelectOption<number>[] = (categories ?? []).map((category) => ({
    value: category.id,
    label: category.name,
    icon: category.icon,
    color: category.color,
    indent: category.depth === 1,
  }));
  const accountOptions: SelectOption<number>[] = (accounts ?? []).map((account) => ({
    value: account.id,
    label: account.name,
    description:
      account.kind === "credit" ? `Credit · ${formatMoney(account.balanceMinor)} available` : formatMoney(account.balanceMinor),
    icon: account.icon,
    color: account.color,
  }));

  const choice: { change: BulkChange; label: string } | null =
    action === "category"
      ? categoryId === null
        ? null
        : { change: { categoryId }, label: categoryOptions.find((option) => option.value === categoryId)?.label ?? "" }
      : action === "account"
        ? accountId === null
          ? null
          : { change: { accountId }, label: accountOptions.find((option) => option.value === accountId)?.label ?? "" }
        : localDate === null
          ? null
          : { change: { localDate }, label: formatLocalDate(localDate, currency.locale) };

  const records = count === 1 ? "1 record" : `${count} records`;
  const hint =
    action === "category"
      ? `Moves ${records} to another ${categoryKind} category.`
      : action === "account"
        ? onlyCash
          ? `Moves ${records}. Incomes can't go to a credit account, so only regular accounts are listed.`
          : `Moves ${records}. Expenses moved to a credit account become credits to pay.`
        : `Moves ${records} to this day. Each keeps its own time; a future day makes them Scheduled.`;

  return (
    <Modal visible transparent animationType="slide" onRequestClose={onClose}>
      <Pressable style={[styles.backdrop, { backgroundColor: colors.overlay }]} onPress={busy ? undefined : onClose} />
      <View style={[styles.sheet, { backgroundColor: colors.surface, paddingBottom: insets.bottom + spacing.md }]}>
        <Text style={[styles.title, { color: colors.text }]}>{TITLES[action]}</Text>
        <Muted>{hint}</Muted>
        {action === "category" ? (
          <SelectField
            label="New category"
            value={categoryId}
            options={categoryOptions}
            onChange={setCategoryId}
            emptyMessage={`No ${categoryKind} categories yet.`}
          />
        ) : action === "account" ? (
          <SelectField label="New account" value={accountId} options={accountOptions} onChange={setAccountId} />
        ) : (
          <DateField label="New date" value={localDate} onChange={setLocalDate} />
        )}
        <ErrorText message={error} />
        <View style={styles.actions}>
          <Button label="Cancel" variant="secondary" onPress={onClose} disabled={busy} style={styles.flex} />
          <Button
            label="Apply"
            onPress={() => (choice ? onApply(choice.change, choice.label) : undefined)}
            disabled={!choice}
            loading={busy}
            style={styles.flex}
          />
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1 },
  sheet: {
    borderTopLeftRadius: radius.lg,
    borderTopRightRadius: radius.lg,
    padding: spacing.lg,
    gap: spacing.md,
  },
  title: { fontSize: font.title, fontWeight: "800" },
  actions: { flexDirection: "row", gap: spacing.sm, paddingTop: spacing.sm },
  flex: { flex: 1 },
});
