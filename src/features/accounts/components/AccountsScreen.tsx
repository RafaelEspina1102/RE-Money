import { router } from "expo-router";
import { AlertTriangle, Plus } from "lucide-react-native";
import { useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";

import { IconBadge } from "@/shared/components/AppIcon";
import { Button, EmptyState, ErrorText, Muted, SectionHeader } from "@/shared/components/controls";
import { MoneyText, useFormatMoney } from "@/shared/components/MoneyText";
import { ProgressBar } from "@/shared/components/ProgressBar";
import { SummaryStats } from "@/shared/components/SummaryStats";
import { font, spacing, useAppTheme } from "@/shared/theme/theme";

import { MoveButtons } from "@/shared/components/MoveButtons";

import { useAccountsList, useAllTimeSummary, useMoveAccount, useRestoreAccount } from "../hooks/useAccounts";
import type { AccountView } from "../services/accountService";

/** All-time totals shared by the Accounts and Categories tabs (architecture §2.2 #7). */
export function AllTimeSummaryHeader() {
  const { data } = useAllTimeSummary();
  const { colors } = useAppTheme();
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
  const restore = useRestoreAccount();
  const move = useMoveAccount();
  const [showArchived, setShowArchived] = useState(false);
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
        <>
          <SectionHeader
            title={`Archived (${archived.length})`}
            right={<Button label={showArchived ? "Hide" : "Show"} variant="ghost" onPress={() => setShowArchived(!showArchived)} />}
          />
          {showArchived
            ? archived.map((account) => (
                <AccountRow
                  key={account.id}
                  account={account}
                  onPress={() => openAccount(account.id)}
                  right={<Button label="Restore" variant="secondary" onPress={() => void restore.mutate(account.id)} />}
                />
              ))
            : null}
          <View style={styles.pad}>
            <ErrorText message={restore.error} />
          </View>
        </>
      ) : null}
    </ScrollView>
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
});
