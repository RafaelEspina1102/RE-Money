import { router } from "expo-router";
import { Check, Plus, X } from "lucide-react-native";
import { type ReactNode, useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { useSettings } from "@/providers/SettingsProvider";
import { Button, ErrorText, Muted, SegmentedControl } from "./controls";
import { DateTimeField } from "./DateTimeField";
import { InstallmentFields, type InstallmentState, useInitialInstallments, useInstallmentPlan } from "./InstallmentFields";
import { useFormatMoney } from "./MoneyText";
import { NegativeBalanceWarning } from "./NegativeBalanceWarning";
import { SelectField, type SelectOption } from "./Pickers";
import { isDirty, useDiscardGuard } from "@/shared/hooks/useDiscardGuard";
import { addMonthsToLocalDate, formatLocalDate, todayLocalDate } from "@/shared/lib/dates";
import { evaluateAmountExpression, minorToInput } from "@/shared/lib/money";
import { font, radius, spacing, useAppTheme } from "@/shared/theme/theme";

import { AmountDisplay, AmountKeypad, applyKey } from "./AmountKeypad";
import { BalancePreview, type BalancePreviewRow } from "./BalancePreview";
import type { AccountChoice } from "./MovementForm";

export type EntryType = "income" | "expense" | "transfer";

export interface CategoryChoice {
  id: number;
  name: string;
  icon: string;
  color: string;
  depth: 0 | 1;
}

export interface EntryValues {
  type: EntryType;
  amountMinor: number | null;
  /** Income/expense account, or transfer source. */
  accountId: number | null;
  toAccountId: number | null;
  categoryId: number | null;
  occurredAt: number;
  note: string;
  /** New credit-account expense/transfer paid in installments (+ screen only). */
  installments?: { count: number | null; totalMinor: number | null; firstDue: string | null } | null;
  /**
   * Income/expense shared with other regular accounts (+ screen only, owner decision 2026-12-11):
   * each other account and its part; `accountId` pays (or receives) the rest.
   */
  splits?: { accountId: number | null; amountMinor: number | null }[] | null;
}

/** A shared-record row as typed: the account and its part (calculator text). */
interface SplitRow {
  accountId: number | null;
  text: string;
}

const TYPE_OPTIONS: { value: EntryType; label: string }[] = [
  { value: "income", label: "Income" },
  { value: "expense", label: "Expense" },
  { value: "transfer", label: "Transfer" },
];

export interface EntryFormProps {
  initial: (EntryValues & { amountMinor: number }) | null;
  accounts: AccountChoice[];
  incomeCategories: CategoryChoice[];
  expenseCategories: CategoryChoice[];
  /** Types offered in the selector; one type hides the selector. */
  allowedTypes?: EntryType[];
  /** Editing: the type can't change. */
  typeLocked?: boolean;
  title?: string;
  dateLabel?: string;
  /** Currency of the amount when it isn't the home currency (foreign recurrences). */
  amountCurrency?: { symbol: string; exponent: number } | null;
  /** Rendered just above the amount, e.g. a currency picker and a converted preview. */
  renderAmountAccessory?: (amountMinor: number | null) => ReactNode;
  /** Extra fields shown under the date (e.g. a recurrence's "Repeats"). */
  extra?: ReactNode;
  extraValid?: boolean;
  extraDirty?: boolean;
  /**
   * `initial` is a saved transaction already counted in the account balances (default). Recurrences
   * pass `false`: their template never moved any money.
   */
  initialAffectsBalance?: boolean;
  /** Offer "Pay in installments" for a new credit-account expense/transfer (the + screen). */
  allowInstallments?: boolean;
  /** Offer "+ Add another account" for an income/expense (the + screen, new and edit). */
  allowSplits?: boolean;
  /** New entry: start on this account if it's active (the home-screen widget's account), not the last used one. */
  preferredAccountId?: number | null;
  pending: boolean;
  error: string | null;
  /** Resolve `true` when saved; the screen then closes. */
  onSubmit: (values: EntryValues) => Promise<boolean>;
}

/** How an entry changes each account's balance (positive increases it). */
function balanceEffect(
  entry: Pick<EntryValues, "type" | "amountMinor" | "accountId" | "toAccountId" | "splits">,
): Map<number, number> {
  const effect = new Map<number, number>();
  const amount = entry.amountMinor ?? 0;
  const add = (id: number | null, delta: number) => {
    if (id !== null) effect.set(id, (effect.get(id) ?? 0) + delta);
  };
  if (entry.type === "income" || entry.type === "expense") {
    // A shared record: each other account its part, the first account the rest.
    const sign = entry.type === "income" ? 1 : -1;
    const others = entry.splits ?? [];
    const othersMinor = others.reduce((sum, part) => sum + (part.amountMinor ?? 0), 0);
    add(entry.accountId, sign * Math.max(amount - othersMinor, 0));
    for (const part of others) add(part.accountId, sign * (part.amountMinor ?? 0));
  } else {
    add(entry.accountId, -amount);
    add(entry.toAccountId, amount);
  }
  return effect;
}

/**
 * The money entry screen (product spec §1): Cancel/Save, type tabs, account +
 * category (or From/To), note, calculator, date and time. Used by the + screen
 * and by recurrences, which add their schedule through `extra`.
 */
export function EntryForm({
  initial,
  accounts,
  incomeCategories,
  expenseCategories,
  allowedTypes = ["income", "expense", "transfer"],
  typeLocked = false,
  title,
  dateLabel,
  amountCurrency = null,
  renderAmountAccessory,
  extra,
  extraValid = true,
  extraDirty = false,
  initialAffectsBalance = true,
  allowInstallments = false,
  allowSplits = false,
  preferredAccountId = null,
  pending,
  error,
  onSubmit,
}: EntryFormProps) {
  const { colors } = useAppTheme();
  const insets = useSafeAreaInsets();
  const { currency: homeCurrency, lastAccountId } = useSettings();
  // Credit accounts: spend or transfer from them only (owner rule 2026-11-19).
  const isCredit = (id: number | null) => accounts.some((account) => account.id === id && account.kind === "credit");
  const cashAccounts = accounts.filter((account) => account.kind !== "credit");
  // The keypad's decimals and symbol follow the amount's currency (JPY/KRW have none).
  const currency = amountCurrency ? { ...homeCurrency, ...amountCurrency } : homeCurrency;
  const formatMoney = useFormatMoney();
  // New entries start on the widget's account or the last account used (if still active); the category is never remembered.
  const isActive = (id: number | null) => id !== null && accounts.some((account) => account.id === id);
  const startAccount = isActive(preferredAccountId)
    ? preferredAccountId
    : isActive(lastAccountId)
      ? lastAccountId
      : (accounts[0]?.id ?? null);

  const [type, setType] = useState<EntryType>(
    initial?.type ?? (allowedTypes.includes("expense") ? "expense" : allowedTypes[0]),
  );
  const [accountId, setAccountId] = useState<number | null>(initial ? initial.accountId : startAccount);
  const [toAccountId, setToAccountId] = useState<number | null>(
    initial?.toAccountId ?? (type === "transfer" ? (cashAccounts.find((account) => account.id !== accountId)?.id ?? null) : null),
  );
  const [categoryId, setCategoryId] = useState<number | null>(initial?.categoryId ?? null);
  const [note, setNote] = useState(initial?.note ?? "");
  const [expression, setExpression] = useState(initial ? minorToInput(initial.amountMinor, currency.exponent) : "");
  const [occurredAt, setOccurredAt] = useState(() => initial?.occurredAt ?? Date.now());
  const initialInstallments = useInitialInstallments();
  const toPlan = useInstallmentPlan();
  const [installments, setInstallments] = useState<InstallmentState>(() => initialInstallments(null));
  const [firstDue, setFirstDue] = useState<string | null>(() => addMonthsToLocalDate(todayLocalDate(), 1));
  const [splits, setSplits] = useState<SplitRow[]>(() =>
    (initial?.splits ?? []).map((part) => ({
      accountId: part.accountId,
      text: part.amountMinor === null ? "" : minorToInput(part.amountMinor, currency.exponent),
    })),
  );
  const form = { type, accountId, toAccountId, categoryId, note, expression, occurredAt, installments, firstDue, splits };
  const [snapshot] = useState(() => form);
  const { leave } = useDiscardGuard(extraDirty || isDirty(form, snapshot));

  const amountMinor = evaluateAmountExpression(expression, currency.exponent);
  const categories = type === "income" ? incomeCategories : expenseCategories;
  // Shared record: the other accounts' parts; the first account takes the rest.
  const shared = type !== "transfer" && splits.length > 0;
  const splitParts = splits.map((row) => ({
    accountId: row.accountId,
    amountMinor: evaluateAmountExpression(row.text, currency.exponent),
  }));
  const restMinor = (amountMinor ?? 0) - splitParts.reduce((sum, part) => sum + Math.max(part.amountMinor ?? 0, 0), 0);
  const splitsValid =
    !shared || (splitParts.every((part) => part.accountId !== null && (part.amountMinor ?? 0) > 0) && restMinor > 0);
  const canSave =
    extraValid &&
    amountMinor !== null &&
    amountMinor > 0 &&
    accountId !== null &&
    splitsValid &&
    (type === "transfer" ? toAccountId !== null && toAccountId !== accountId : categoryId !== null);

  const changeType = (next: EntryType) => {
    if (next === type) return;
    setType(next);
    setCategoryId(null);
    if (next === "transfer") setSplits([]);
    if (next === "income" && isCredit(accountId)) setAccountId(cashAccounts[0]?.id ?? null);
    if (next === "transfer" && toAccountId === null) {
      setToAccountId(cashAccounts.find((account) => account.id !== accountId)?.id ?? null);
    }
  };

  const save = async () => {
    if (!canSave || pending) return;
    const plan = offerInstallments ? toPlan(installments) : null;
    const values = { type, amountMinor, accountId, toAccountId, categoryId, occurredAt, note, splits: shared ? splitParts : null };
    if (await onSubmit(plan ? { ...values, installments: { ...plan, firstDue } } : values)) leave();
  };

  const accountOptions: SelectOption<number>[] = accounts.map((account) => ({
    value: account.id,
    label: account.name,
    description:
      account.kind === "credit" ? `Credit · ${formatMoney(account.balanceMinor)} available` : formatMoney(account.balanceMinor),
    icon: account.icon,
    color: account.color,
  }));
  const cashOptions = accountOptions.filter((option) => !isCredit(option.value));
  // "+ Add another account": income/expense on a regular account, while another regular account is free.
  const usedIds = [accountId, ...splits.map((row) => row.accountId)];
  const freeCash = cashOptions.filter((option) => !usedIds.includes(option.value));
  const canAddSplit = allowSplits && !extra && type !== "transfer" && accountId !== null && !isCredit(accountId) && freeCash.length > 0;
  const firstAccountName = accounts.find((account) => account.id === accountId)?.name ?? "The first account";
  const updateSplit = (index: number, change: Partial<SplitRow>) =>
    setSplits((rows) => rows.map((row, at) => (at === index ? { ...row, ...change } : row)));
  // A credit is created when money comes from a credit account (expense or transfer).
  const createsCredit = type !== "income" && isCredit(accountId) && !initial;
  const offerInstallments = allowInstallments && createsCredit && !extra;
  const categoryOptions: SelectOption<number>[] = categories.map((category) => ({
    value: category.id,
    label: category.name,
    icon: category.icon,
    color: category.color,
    indent: category.depth === 1,
  }));
  const tone = type === "income" ? "income" : type === "expense" ? "expense" : "neutral";
  // Balance preview: updates on every key. An unfinished expression ("100+") previews what's typed so far.
  const previewMinor = Math.max(evaluateAmountExpression(expression.replace(/[+\-−\s]+$/, ""), currency.exponent) ?? 0, 0);
  const newEffect = balanceEffect({ type, amountMinor: previewMinor, accountId, toAccountId, splits: shared ? splitParts : null });
  // Editing a saved transaction: its old amount is already in the balances, so take it back out first.
  const oldEffect = initial && initialAffectsBalance ? balanceEffect(initial) : new Map<number, number>();
  const previewIds = [
    ...new Set([
      accountId,
      ...(shared ? splits.map((row) => row.accountId) : []),
      type === "transfer" && toAccountId !== accountId ? toAccountId : null,
    ]),
  ];
  const previewRows: BalancePreviewRow[] = previewIds.flatMap((id) => {
    const account = id === null ? undefined : accounts.find((candidate) => candidate.id === id);
    if (!account) return [];
    return [
      {
        accountId: account.id,
        accountName: account.name,
        icon: account.icon,
        color: account.color,
        currentMinor: account.balanceMinor,
        afterMinor: account.balanceMinor - (oldEffect.get(account.id) ?? 0) + (newEffect.get(account.id) ?? 0),
        credit: account.kind === "credit",
      },
    ];
  });
  // The low-balance warning watches every account money leaves (expense, shared expense, transfer source).
  const sources = type !== "income" ? previewRows.filter((row) => (newEffect.get(row.accountId) ?? 0) < 0) : [];
  // Balances are in the home currency, so skip the preview for foreign amounts.
  const showPreview = !amountCurrency && previewRows.length > 0;

  return (
    <View style={[styles.screen, { backgroundColor: colors.background, paddingTop: insets.top, paddingBottom: insets.bottom }]}>
      <View style={[styles.topBar, { borderColor: colors.border }]}>
        <Pressable accessibilityRole="button" onPress={() => router.back()} style={styles.topButton} hitSlop={8}>
          <X size={22} color={colors.text} />
          <Text style={[styles.topText, { color: colors.text }]}>Cancel</Text>
        </Pressable>
        {title ? (
          <Text numberOfLines={1} style={[styles.title, { color: colors.text }]} accessibilityRole="header">
            {title}
          </Text>
        ) : null}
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
        {allowedTypes.length > 1 ? (
          <View style={styles.typeRow}>
            <SegmentedControl
              options={TYPE_OPTIONS.filter((option) => allowedTypes.includes(option.value))}
              value={type}
              onChange={changeType}
              disabled={typeLocked}
            />
          </View>
        ) : null}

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
                options={cashOptions.filter((option) => option.value !== accountId)}
                onChange={setToAccountId}
                emptyMessage="Add a second regular account to transfer to. Credit accounts can't receive transfers."
              />
            </View>
          </View>
        ) : (
          <View style={styles.pickers}>
            <View style={styles.flex}>
              <SelectField
                label="Account"
                value={accountId}
                options={
                  shared
                    ? cashOptions.filter((option) => !splits.some((row) => row.accountId === option.value))
                    : type === "income"
                      ? cashOptions
                      : accountOptions
                }
                onChange={setAccountId}
              />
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

        {shared ? (
          <View style={styles.splits}>
            <View style={styles.restRow}>
              <Text style={[styles.restLabel, { color: colors.textMuted }]}>
                {firstAccountName} {type === "income" ? "gets" : "pays"} the rest
              </Text>
              <Text style={[styles.restValue, { color: restMinor > 0 ? colors.text : colors.expense }]}>
                {formatMoney(Math.max(restMinor, 0))}
              </Text>
            </View>
            {splits.map((row, index) => (
              <View key={index} style={styles.splitRow}>
                <View style={styles.flex}>
                  <SelectField
                    label={`Account ${index + 2}`}
                    value={row.accountId}
                    options={cashOptions.filter(
                      (option) => option.value === row.accountId || !usedIds.includes(option.value),
                    )}
                    onChange={(value) => updateSplit(index, { accountId: value })}
                    emptyMessage="Add another regular account to share a record. Credit accounts pay alone."
                  />
                </View>
                <View style={styles.partBox}>
                  <Text style={[styles.partLabel, { color: colors.textMuted }]}>Its part</Text>
                  <TextInput
                    value={row.text}
                    onChangeText={(text) => updateSplit(index, { text })}
                    keyboardType="decimal-pad"
                    placeholder="0"
                    placeholderTextColor={colors.textMuted}
                    accessibilityLabel={`Account ${index + 2} part`}
                    style={[styles.partInput, { color: colors.text, backgroundColor: colors.surfaceAlt, borderColor: colors.border }]}
                  />
                </View>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={`Remove account ${index + 2}`}
                  hitSlop={8}
                  onPress={() => setSplits((rows) => rows.filter((_, at) => at !== index))}
                  style={[styles.removeSplit, { backgroundColor: colors.surfaceAlt }]}
                >
                  <X size={16} color={colors.text} />
                </Pressable>
              </View>
            ))}
            {amountMinor !== null && amountMinor > 0 && restMinor <= 0 ? (
              <Text style={[styles.splitHint, { color: colors.expense }]}>
                The other accounts must add up to less than the total, so {firstAccountName} {type === "income" ? "gets" : "pays"} the rest.
              </Text>
            ) : null}
          </View>
        ) : null}
        {canAddSplit ? (
          <Pressable
            accessibilityRole="button"
            accessibilityHint={`Share this ${type} with another account. Type the total below; ${firstAccountName} ${type === "income" ? "gets" : "pays"} the rest.`}
            onPress={() => setSplits((rows) => [...rows, { accountId: freeCash[0]?.value ?? null, text: "" }])}
            style={styles.addSplit}
            hitSlop={4}
          >
            <Plus size={16} color={colors.primary} />
            <Text style={[styles.addSplitText, { color: colors.primary }]}>Add another account</Text>
          </Pressable>
        ) : null}

        <TextInput
          value={note}
          onChangeText={setNote}
          placeholder="Notes (optional)"
          placeholderTextColor={colors.textMuted}
          accessibilityLabel="Notes"
          maxLength={500}
          style={[styles.note, { color: colors.text, backgroundColor: colors.surfaceAlt }]}
        />

        {showPreview ? (
          <View style={[styles.date, styles.preview]}>
            <BalancePreview rows={previewRows} />
            {previewMinor > 0
              ? sources.map((source) => (
                  <NegativeBalanceWarning
                    key={source.accountId}
                    accountName={source.accountName}
                    resultMinor={source.afterMinor}
                    credit={source.credit}
                  />
                ))
              : null}
          </View>
        ) : null}

        {createsCredit ? (
          <View style={[styles.notice, { backgroundColor: colors.surfaceAlt }]}>
            <Muted>
              {extra
                ? "Paid with a credit account: each repeat also adds a credit in Debt → Credit, due a month after it. Paying it there gives the credit back."
                : installments.enabled && offerInstallments
                  ? "Paid with a credit account: this also adds a credit in Debt → Credit, paid in the installments below. Each payment gives the price back to the card."
                  : `Paid with a credit account: this also adds a credit in Debt → Credit, due ${formatLocalDate(
                      addMonthsToLocalDate(todayLocalDate(), 1),
                      homeCurrency.locale,
                    )}. Paying it there gives the credit back.`}
            </Muted>
            {offerInstallments ? (
              <InstallmentFields
                state={installments}
                onChange={setInstallments}
                amountMinor={amountMinor}
                firstDue={firstDue}
                onFirstDueChange={setFirstDue}
              />
            ) : null}
          </View>
        ) : null}
        {renderAmountAccessory ? <View style={styles.date}>{renderAmountAccessory(amountMinor)}</View> : null}
        <AmountDisplay expression={expression} tone={tone} currencyOverride={amountCurrency ?? undefined} />
        <AmountKeypad onKey={(key) => setExpression((current) => applyKey(current, key, currency.exponent))} />

        <View style={styles.date}>
          <DateTimeField value={occurredAt} onChange={setOccurredAt} label={dateLabel} />
        </View>
        {amountMinor !== null && amountMinor <= 0 && expression !== "" ? (
          <Text style={[styles.hint, { color: colors.expense }]}>The amount must be greater than zero.</Text>
        ) : null}
        {extra ? <View style={styles.date}>{extra}</View> : null}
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
  title: { flex: 1, textAlign: "center", fontSize: font.title, fontWeight: "800", marginHorizontal: spacing.sm },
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
  preview: { gap: spacing.sm },
  hint: { paddingHorizontal: spacing.lg, fontSize: font.small },
  splits: { paddingHorizontal: spacing.lg, gap: spacing.sm },
  restRow: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  restLabel: { fontSize: font.small, fontWeight: "600" },
  restValue: { fontSize: font.body, fontWeight: "700", fontVariant: ["tabular-nums"] },
  splitRow: { flexDirection: "row", alignItems: "flex-end", gap: spacing.sm },
  partBox: { width: 110, gap: spacing.xs },
  partLabel: { fontSize: font.small, fontWeight: "600" },
  partInput: {
    minHeight: 48,
    borderRadius: radius.md,
    borderWidth: 1,
    paddingHorizontal: spacing.md,
    fontSize: font.body,
    textAlign: "right",
  },
  removeSplit: { width: 36, height: 36, borderRadius: 18, alignItems: "center", justifyContent: "center", marginBottom: 6 },
  splitHint: { fontSize: font.small },
  addSplit: { flexDirection: "row", alignItems: "center", gap: spacing.xs, paddingHorizontal: spacing.lg, minHeight: 32, alignSelf: "flex-start" },
  addSplitText: { fontSize: font.small, fontWeight: "700" },
  hintBox: { paddingHorizontal: spacing.lg },
});
