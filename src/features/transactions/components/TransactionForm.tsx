import { router } from "expo-router";
import { Check, X } from "lucide-react-native";
import { useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import type { CategoryOption } from "@/features/categories/services/categoryService";
import type { AccountOption } from "@/features/accounts/services/accountService";
import { useSettings } from "@/providers/SettingsProvider";
import { Button, ErrorText, Muted, SegmentedControl } from "@/shared/components/controls";
import { DateTimeField } from "@/shared/components/DateTimeField";
import { useFormatMoney } from "@/shared/components/MoneyText";
import { NegativeBalanceWarning } from "@/shared/components/NegativeBalanceWarning";
import { SelectField, type SelectOption } from "@/shared/components/Pickers";
import { isDirty, useDiscardGuard } from "@/shared/hooks/useDiscardGuard";
import { newIdempotencyKey } from "@/shared/lib/ids";
import { evaluateAmountExpression, minorToInput } from "@/shared/lib/money";
import { font, radius, spacing, useAppTheme } from "@/shared/theme/theme";

import { useCreateTransaction, useUpdateTransaction } from "../hooks/useTransactions";
import type { OrdinaryType, TransactionFormValues } from "../services/transactionService";
import { AmountDisplay, AmountKeypad, applyKey } from "./AmountKeypad";

const TYPE_OPTIONS: { value: OrdinaryType; label: string }[] = [
  { value: "income", label: "Income" },
  { value: "expense", label: "Expense" },
  { value: "transfer", label: "Transfer" },
];

export interface TransactionFormProps {
  id: number | null;
  initial: TransactionFormValues | null;
  accounts: AccountOption[];
  incomeCategories: CategoryOption[];
  expenseCategories: CategoryOption[];
}

/**
 * The + screen (product spec §1): Cancel/Save, type tabs, account + category
 * (or From/To), note, calculator, date and time.
 */
export function TransactionForm({ id, initial, accounts, incomeCategories, expenseCategories }: TransactionFormProps) {
  const { colors } = useAppTheme();
  const insets = useSafeAreaInsets();
  const { currency, lastAccountId } = useSettings();
  const formatMoney = useFormatMoney();
  const create = useCreateTransaction();
  const update = useUpdateTransaction();
  const [idempotencyKey] = useState(newIdempotencyKey);
  // New entries start on the last account used (if still active); the category is never remembered.
  const startAccount = accounts.some((account) => account.id === lastAccountId) ? lastAccountId : (accounts[0]?.id ?? null);

  const [type, setType] = useState<OrdinaryType>(initial?.type ?? "expense");
  const [accountId, setAccountId] = useState<number | null>(initial ? initial.accountId : startAccount);
  const [toAccountId, setToAccountId] = useState<number | null>(initial?.toAccountId ?? null);
  const [categoryId, setCategoryId] = useState<number | null>(initial?.categoryId ?? null);
  const [note, setNote] = useState(initial?.note ?? "");
  const [expression, setExpression] = useState(initial ? minorToInput(initial.amountMinor, currency.exponent) : "");
  const [occurredAt, setOccurredAt] = useState(() => initial?.occurredAt ?? Date.now());
  const [snapshot] = useState(() => ({ type, accountId, toAccountId, categoryId, note, expression, occurredAt }));
  const { leave } = useDiscardGuard(
    isDirty({ type, accountId, toAccountId, categoryId, note, expression, occurredAt }, snapshot),
  );

  const amountMinor = evaluateAmountExpression(expression, currency.exponent);
  const categories = type === "income" ? incomeCategories : expenseCategories;
  const canSave =
    amountMinor !== null &&
    amountMinor > 0 &&
    accountId !== null &&
    (type === "transfer" ? toAccountId !== null && toAccountId !== accountId : categoryId !== null);
  const pending = create.pending || update.pending;
  const error = create.error ?? update.error;

  const changeType = (next: OrdinaryType) => {
    if (next === type) return;
    setType(next);
    setCategoryId(null);
    if (next === "transfer" && toAccountId === null) {
      setToAccountId(accounts.find((account) => account.id !== accountId)?.id ?? null);
    }
  };

  const save = async () => {
    if (!canSave || pending) return;
    const input = { type, amountMinor, accountId, toAccountId, categoryId, occurredAt, note };
    const result = id === null ? await create.mutate(input, idempotencyKey) : await update.mutate(id, input);
    if (result.ok) leave();
  };

  const accountOptions: SelectOption<number>[] = accounts.map((account) => ({
    value: account.id,
    label: account.name,
    description: formatMoney(account.balanceMinor),
    icon: account.icon,
    color: account.color,
  }));
  const categoryOptions: SelectOption<number>[] = categories.map((category) => ({
    value: category.id,
    label: category.name,
    icon: category.icon,
    color: category.color,
    indent: category.depth === 1,
  }));
  const tone = type === "income" ? "income" : type === "expense" ? "expense" : "neutral";
  // Projected balance of the account money leaves (expense / transfer source).
  const source = type !== "income" ? accounts.find((account) => account.id === accountId) : undefined;
  const reclaimed =
    initial && initial.type !== "income" && initial.accountId === accountId ? initial.amountMinor : 0;

  return (
    <View style={[styles.screen, { backgroundColor: colors.background, paddingTop: insets.top, paddingBottom: insets.bottom }]}>
      <View style={[styles.topBar, { borderColor: colors.border }]}>
        <Pressable accessibilityRole="button" onPress={() => router.back()} style={styles.topButton} hitSlop={8}>
          <X size={22} color={colors.text} />
          <Text style={[styles.topText, { color: colors.text }]}>Cancel</Text>
        </Pressable>
        <Pressable
          accessibilityRole="button"
          accessibilityState={{ disabled: !canSave || pending }}
          disabled={!canSave || pending}
          onPress={save}
          style={[styles.topButton, { opacity: canSave && !pending ? 1 : 0.4 }]}
          hitSlop={8}
        >
          <Check size={22} color={colors.primary} />
          <Text style={[styles.topText, { color: colors.primary }]}>Save</Text>
        </Pressable>
      </View>

      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.body}>
        <View style={styles.typeRow}>
          <SegmentedControl options={TYPE_OPTIONS} value={type} onChange={changeType} disabled={id !== null} />
        </View>

        {accounts.length === 0 ? (
          <View style={[styles.notice, { backgroundColor: colors.surfaceAlt }]}>
            <Muted>You need an account before recording money.</Muted>
            <Button label="Add an account" variant="secondary" onPress={() => router.push("/account")} />
          </View>
        ) : type === "transfer" ? (
          <View style={styles.pickers}>
            <View style={styles.flex}>
              <SelectField label="From" value={accountId} options={accountOptions} onChange={setAccountId} />
            </View>
            <View style={styles.flex}>
              <SelectField
                label="To"
                value={toAccountId}
                options={accountOptions.filter((option) => option.value !== accountId)}
                onChange={setToAccountId}
                emptyMessage="Add a second account to transfer between accounts."
              />
            </View>
          </View>
        ) : (
          <View style={styles.pickers}>
            <View style={styles.flex}>
              <SelectField label="Account" value={accountId} options={accountOptions} onChange={setAccountId} />
            </View>
            <View style={styles.flex}>
              <SelectField
                label="Category"
                value={categoryId}
                options={categoryOptions}
                onChange={setCategoryId}
                emptyMessage={`No ${type} categories yet.`}
                emptyAction={
                  <Button
                    label={`Add ${type} category`}
                    variant="secondary"
                    onPress={() => router.push({ pathname: "/category", params: { kind: type } })}
                  />
                }
              />
            </View>
          </View>
        )}

        <TextInput
          value={note}
          onChangeText={setNote}
          placeholder="Notes (optional)"
          placeholderTextColor={colors.textMuted}
          accessibilityLabel="Notes"
          maxLength={500}
          style={[styles.note, { color: colors.text, backgroundColor: colors.surfaceAlt }]}
        />

        {source && amountMinor && amountMinor > 0 ? (
          <View style={styles.date}>
            <NegativeBalanceWarning accountName={source.name} resultMinor={source.balanceMinor + reclaimed - amountMinor} />
          </View>
        ) : null}
        <AmountDisplay expression={expression} tone={tone} />
        <AmountKeypad onKey={(key) => setExpression((current) => applyKey(current, key, currency.exponent))} />

        <View style={styles.date}>
          <DateTimeField value={occurredAt} onChange={setOccurredAt} />
        </View>
        {amountMinor !== null && amountMinor <= 0 && expression !== "" ? (
          <Text style={[styles.hint, { color: colors.expense }]}>The amount must be greater than zero.</Text>
        ) : null}
        <View style={styles.hintBox}>
          <ErrorText message={error} />
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  topBar: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingHorizontal: spacing.lg,
    minHeight: 56,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  topButton: { flexDirection: "row", alignItems: "center", gap: spacing.xs, minHeight: 44 },
  topText: { fontSize: font.title, fontWeight: "700" },
  body: { paddingBottom: spacing.xl, gap: spacing.md },
  typeRow: { paddingHorizontal: spacing.lg, paddingTop: spacing.md },
  pickers: { flexDirection: "row", gap: spacing.sm, paddingHorizontal: spacing.lg },
  flex: { flex: 1 },
  notice: { marginHorizontal: spacing.lg, padding: spacing.md, borderRadius: radius.md, gap: spacing.sm },
  note: {
    marginHorizontal: spacing.lg,
    minHeight: 48,
    borderRadius: radius.md,
    paddingHorizontal: spacing.md,
    fontSize: font.body,
  },
  date: { paddingHorizontal: spacing.lg },
  hint: { paddingHorizontal: spacing.lg, fontSize: font.small },
  hintBox: { paddingHorizontal: spacing.lg },
});
