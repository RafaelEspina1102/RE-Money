import { router } from "expo-router";
import { AlertTriangle, Archive, ListFilter, Plus, X } from "lucide-react-native";
import { useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";

import { IconBadge } from "@/shared/components/AppIcon";
import { Button, EmptyState, ErrorText, Muted, SectionHeader } from "@/shared/components/controls";
import { MultiSelectSheet } from "@/shared/components/Pickers";
import { MoneyText, useFormatMoney } from "@/shared/components/MoneyText";
import { ProgressBar } from "@/shared/components/ProgressBar";
import { SummaryStats } from "@/shared/components/SummaryStats";
import { font, radius, spacing, useAppTheme } from "@/shared/theme/theme";

import { MoveButtons } from "@/shared/components/MoveButtons";

import { useAccountOptions, useAccountsList, useAllTimeSummary, useMoveAccount, useRestoreAccount } from "../hooks/useAccounts";
import type { AccountView } from "../services/accountService";
import { NetWorthCard } from "./NetWorthCard";

/**
 * All-time totals shared by the Accounts and Categories tabs (architecture §2.2 #7).
 * The Accounts tab passes `accountFilter`: picking accounts limits the balance,
 * income and expense to them.
 */
export function AllTimeSummaryHeader({
  accountFilter,
}: {
  accountFilter?: { value: number[]; onChange: (ids: number[]) => void };
}) {
  const { colors } = useAppTheme();
  const [open, setOpen] = useState(false);
  const { data: options } = useAccountOptions("cash");
  // Accounts archived since they were picked drop out of the filter.
  const chosen = (options ?? []).filter((account) => accountFilter?.value.includes(account.id));
  const ids = chosen.map((account) => account.id);
  const { data } = useAllTimeSummary(ids);
  const names = chosen.map((account) => account.name);
  const summary = names.length <= 2 ? names.join(", ") : `${names.length} accounts`;
  return (
    <View style={{ backgroundColor: colors.surface, borderBottomWidth: 1, borderColor: colors.border, paddingTop: spacing.md }}>
      <Muted style={styles.totalLabel}>TOTAL BALANCE</Muted>
      <MoneyText minor={data?.totalBalanceMinor ?? 0} style={[styles.total]} label="Total balance" />
      <SummaryStats
        stats={[
          { label: "Total expenses", minor: data?.expenseMinor ?? 0, tone: "expense" },
          { label: "Total income", minor: data?.incomeMinor ?? 0, tone: "income" },
        ]}
      />
      {accountFilter && (options?.length ?? 0) > 1 ? (
        <View style={styles.filterBar}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={ids.length ? `Showing ${summary}. Change accounts` : "Choose accounts for the total"}
            onPress={() => setOpen(true)}
            style={[styles.filterChip, { backgroundColor: ids.length ? colors.primary : colors.surfaceAlt }]}
          >
            <ListFilter size={16} color={ids.length ? colors.onPrimary : colors.text} />
            <Text numberOfLines={1} style={[styles.filterText, { color: ids.length ? colors.onPrimary : colors.text }]}>
              {ids.length ? `Only ${summary}` : "All accounts"}
            </Text>
          </Pressable>
          {ids.length ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Show all accounts"
              hitSlop={8}
              onPress={() => accountFilter.onChange([])}
              style={[styles.filterClear, { backgroundColor: colors.surfaceAlt }]}
            >
              <X size={16} color={colors.text} />
            </Pressable>
          ) : null}
          <MultiSelectSheet<number>
            visible={open}
            title="Total balance from"
            hint="Pick the accounts to total. Total balance, expenses and income then count only them. Credit accounts are never part of Total balance."
            sections={[
              {
                title: "Accounts",
                options: (options ?? []).map((account) => ({
                  value: account.id,
                  label: account.name,
                  icon: account.icon,
                  color: account.color,
                })),
              },
            ]}
            selected={ids}
            onToggle={(id) =>
              accountFilter.onChange(ids.includes(id) ? ids.filter((item) => item !== id) : [...ids, id])
            }
            onClear={() => accountFilter.onChange([])}
            onClose={() => setOpen(false)}
          />
        </View>
      ) : null}
    </View>
  );
}

function AccountRow({
  account,
  onPress,
  right,
}: {
  account: AccountView;
  onPress?: () => void;
  right?: React.ReactNode;
}) {
  const { colors } = useAppTheme();
  if (account.kind === "credit") return <CreditAccountRow account={account} onPress={onPress} right={right} />;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityHint="Edit or delete this account"
      onPress={onPress}
      disabled={!onPress}
      style={({ pressed }) => [styles.row, { backgroundColor: pressed ? colors.surfaceAlt : colors.surface }]}
    >
      <IconBadge name={account.icon} color={account.color} />
      <View style={styles.nameBox}>
        <Text numberOfLines={1} style={[styles.name, { color: colors.text }]}>
          {account.name}
        </Text>
        {account.balanceMinor < 0 && !account.archived ? (
          <View style={styles.warning}>
            <AlertTriangle size={12} color={colors.warning} />
            <Text style={{ color: colors.warning, fontSize: 12, fontWeight: "600" }}>Negative balance</Text>
          </View>
        ) : null}
      </View>
      {right ?? (
        <MoneyText
          minor={account.balanceMinor}
          tone={account.balanceMinor < 0 ? "auto" : "plain"}
          style={styles.balance}
          label={`${account.name} balance`}
        />
      )}
    </Pressable>
  );
}

/** A credit account: available credit (its balance) out of the limit, and how much is used. */
function CreditAccountRow({
  account,
  onPress,
  right,
}: {
  account: AccountView;
  onPress?: () => void;
  right?: React.ReactNode;
}) {
  const { colors } = useAppTheme();
  const formatMoney = useFormatMoney();
  const limit = account.openingBalanceMinor;
  const used = Math.max(limit - account.balanceMinor, 0);
  const over = account.balanceMinor < 0;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityHint="Edit or archive this credit account"
      onPress={onPress}
      disabled={!onPress}
      style={({ pressed }) => [styles.creditRow, { backgroundColor: pressed ? colors.surfaceAlt : colors.surface }]}
    >
      <View style={styles.creditTop}>
        <IconBadge name={account.icon} color={account.color} />
        <View style={styles.nameBox}>
          <Text numberOfLines={1} style={[styles.name, { color: colors.text }]}>
            {account.name}
          </Text>
          <Text style={{ color: over ? colors.warning : colors.textMuted, fontSize: 12, fontWeight: "600" }}>
            {over ? "Over the limit · " : "Used "}
            {formatMoney(used)} of {formatMoney(limit)}
          </Text>
          {account.depositMinor > 0 ? (
            <Text style={{ color: colors.textMuted, fontSize: 12 }}>
              Secured · deposit {formatMoney(account.depositMinor)}
            </Text>
          ) : null}
        </View>
        {right ?? (
          <View style={{ alignItems: "flex-end" }}>
            <MoneyText
              minor={account.balanceMinor}
              tone={over ? "auto" : "plain"}
              style={styles.balance}
              label={`${account.name} available credit`}
            />
            <Text style={{ color: colors.textMuted, fontSize: 11 }}>available</Text>
          </View>
        )}
      </View>
      <ProgressBar
        ratio={limit > 0 ? Math.min(used / limit, 1) : 0}
        color={over ? colors.expense : colors.primary}
        label={`${account.name} credit used`}
      />
    </Pressable>
  );
}

function AccountSection({
  accounts,
  arranging,
  onOpen,
  onMove,
}: {
  accounts: AccountView[];
  arranging: boolean;
  onOpen: (id: number) => void;
  onMove: (id: number, direction: "up" | "down") => void;
}) {
  return (
    <>
      {accounts.map((account, index) =>
        arranging ? (
          <AccountRow
            key={account.id}
            account={account}
            right={
              <MoveButtons
                label={account.name}
                canMoveUp={index > 0}
                canMoveDown={index < accounts.length - 1}
                onMove={(direction) => onMove(account.id, direction)}
              />
            }
          />
        ) : (
          <AccountRow key={account.id} account={account} onPress={() => onOpen(account.id)} />
        ),
      )}
    </>
  );
}

export function AccountsScreen() {
  const { data } = useAccountsList();
  const move = useMoveAccount();
  const [arranging, setArranging] = useState(false);
  const { colors } = useAppTheme();
  const active = data?.active ?? [];
  const credit = data?.credit ?? [];
  const archived = data?.archived ?? [];
  const openAccount = (id: number) => router.push({ pathname: "/account", params: { id: String(id) } });

  return (
    <ScrollView contentContainerStyle={styles.list}>
      <SectionHeader
        title="Accounts"
        right={
          active.length > 1 || credit.length > 1 ? (
            <Button label={arranging ? "Done" : "Arrange"} variant="ghost" onPress={() => setArranging(!arranging)} />
          ) : null
        }
      />
      {arranging ? <Muted style={styles.hint}>Use ↑ ↓ to change the order. Account pickers use the same order.</Muted> : null}
      {active.length === 0 ? (
        <EmptyState title="No accounts yet" message="Add an account such as Cash, Bank or E-wallet." />
      ) : (
        <AccountSection
          accounts={active}
          arranging={arranging}
          onOpen={openAccount}
          onMove={(id, direction) => void move.mutate(id, direction)}
        />
      )}
      <View style={styles.pad}>
        <Button label="Add new account" icon={<Plus size={18} color="#FFFFFF" />} onPress={() => router.push("/account")} />
      </View>
      <SectionHeader title="Credit accounts" />
      {credit.length === 0 ? (
        <Muted style={styles.hint}>
          Add a credit card as a credit account. Its balance is the credit you have left; spending from it adds a credit
          to pay in Debt → Credit.
        </Muted>
      ) : (
        <AccountSection
          accounts={credit}
          arranging={arranging}
          onOpen={openAccount}
          onMove={(id, direction) => void move.mutate(id, direction)}
        />
      )}
      <View style={styles.pad}>
        <Button
          label="Add credit account"
          variant="secondary"
          icon={<Plus size={18} color={colors.text} />}
          onPress={() => router.push({ pathname: "/account", params: { kind: "credit" } })}
        />
      </View>
      {archived.length > 0 ? (
        <View style={styles.pad}>
          <Button
            label={`Archived accounts (${archived.length})`}
            variant="ghost"
            icon={<Archive size={18} color={colors.primary} />}
            onPress={() => router.push({ pathname: "/recently-deleted", params: { tab: "archived" } })}
          />
          <Muted style={{ textAlign: "center" }}>Archived accounts are in Recently deleted → Archived.</Muted>
        </View>
      ) : null}
      <NetWorthCard />
    </ScrollView>
  );
}

/**
 * Recently deleted → Archived: archived accounts with Restore. They can't be
 * deleted from here (owner decision 2026-11-21): their records stay so debts,
 * credits, savings and transfers keep adding up.
 */
export function ArchivedAccountsList() {
  const { data } = useAccountsList();
  const restore = useRestoreAccount();
  const archived = data?.archived ?? [];
  return (
    <>
      <SectionHeader title={`Accounts (${archived.length})`} />
      {archived.length === 0 ? <Muted style={styles.hint}>No archived accounts.</Muted> : null}
      {archived.map((account) => (
        <AccountRow
          key={account.id}
          account={account}
          right={
            <View style={{ alignItems: "flex-end", gap: 4 }}>
              <MoneyText minor={account.balanceMinor} style={styles.balance} label={`${account.name} balance`} />
              <Button label="Restore" variant="secondary" disabled={restore.pending} onPress={() => void restore.mutate(account.id)} />
            </View>
          }
        />
      ))}
      <View style={styles.pad}>
        <ErrorText message={restore.error} />
      </View>
    </>
  );
}

const styles = StyleSheet.create({
  list: { paddingBottom: 140 },
  totalLabel: { textAlign: "center", fontWeight: "700", letterSpacing: 0.6 },
  total: { textAlign: "center", fontSize: font.huge, fontWeight: "800" },
  row: { flexDirection: "row", alignItems: "center", gap: spacing.md, paddingHorizontal: spacing.lg, minHeight: 64 },
  nameBox: { flex: 1, gap: 2 },
  name: { fontSize: font.body, fontWeight: "600" },
  warning: { flexDirection: "row", alignItems: "center", gap: 4 },
  balance: { fontSize: font.body, fontWeight: "700" },
  creditRow: { paddingHorizontal: spacing.lg, paddingVertical: spacing.sm, gap: spacing.sm },
  creditTop: { flexDirection: "row", alignItems: "center", gap: spacing.md },
  pad: { padding: spacing.lg },
  hint: { paddingHorizontal: spacing.lg, paddingBottom: spacing.sm },
  filterBar: { flexDirection: "row", alignItems: "center", gap: spacing.sm, paddingHorizontal: spacing.lg, paddingBottom: spacing.sm },
  filterChip: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
    minHeight: 36,
    paddingHorizontal: spacing.md,
    borderRadius: radius.pill,
  },
  filterText: { flex: 1, fontSize: font.small, fontWeight: "700" },
  filterClear: { width: 36, height: 36, borderRadius: 18, alignItems: "center", justifyContent: "center" },
});
