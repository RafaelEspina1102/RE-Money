import { router } from "expo-router";
import { Alert, StyleSheet, Text, View } from "react-native";

import { useSettings } from "@/providers/SettingsProvider";
import { Button, ErrorText, Muted, SectionHeader } from "@/shared/components/controls";
import { FloatingCard } from "@/shared/components/FloatingCard";
import { MoneyText } from "@/shared/components/MoneyText";
import { MovementHistory } from "@/shared/components/MovementHistory";
import { ProgressBar } from "@/shared/components/ProgressBar";
import { formatLocalDate } from "@/shared/lib/dates";
import { font, spacing, useAppTheme } from "@/shared/theme/theme";

import {
  useDeleteSavingsGoalWithHistory,
  useDeleteSavingsMovement,
  useReopenSavingsGoal,
  useSavingsDetail,
} from "../hooks/useSavings";

export function SavingsDetailCard({ id }: { id: number }) {
  const { data } = useSavingsDetail(id);
  const { colors } = useAppTheme();
  const { currency } = useSettings();
  const deleteMovement = useDeleteSavingsMovement();
  const reopen = useReopenSavingsGoal();
  const destroy = useDeleteSavingsGoalWithHistory();
  if (!data) {
    return (
      <FloatingCard title="Savings goal">
        <Muted>This goal no longer exists.</Muted>
      </FloatingCard>
    );
  }
  const confirmDelete = () =>
    Alert.alert(
      "Delete goal and its history?",
      "The goal and all its deposits and withdrawals are removed, and account balances are restored.",
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Delete everything",
          style: "destructive",
          onPress: async () => {
            const result = await destroy.mutate(id);
            if (result.ok) router.back();
          },
        },
      ],
    );
  const go = (mode: string) => router.push({ pathname: "/savings-transfer", params: { mode, id: String(id) } });
  return (
    <FloatingCard
      title={data.name}
      footer={
        <>
          <Button label="Delete" variant="danger" onPress={confirmDelete} />
          {data.closed ? <Button label="Reopen" variant="secondary" onPress={() => void reopen.mutate(id)} /> : null}
          <Button label="Edit" onPress={() => router.replace({ pathname: "/savings-goal", params: { id: String(id) } })} />
        </>
      }
    >
      <View style={styles.line}>
        <Text style={{ color: colors.textMuted }}>Goal</Text>
        <MoneyText minor={data.targetMinor} style={styles.amount} />
      </View>
      <View style={styles.line}>
        <Text style={{ color: colors.textMuted }}>Saved</Text>
        <MoneyText minor={data.progressMinor} style={styles.amount} />
      </View>
      <ProgressBar ratio={data.closed ? 1 : data.ratio} color={data.completed ? colors.income : colors.primary} />
      <View style={styles.line}>
        <Text style={{ color: colors.text, fontWeight: "700" }}>
          {data.closed ? "Closed" : data.reached ? "Goal reached" : "Remaining"}
        </Text>
        {data.closed || data.reached ? null : <MoneyText minor={data.remainingMinor} style={styles.amount} />}
      </View>
      {data.dueDate ? <Muted>Target date {formatLocalDate(data.dueDate, currency.locale)}</Muted> : null}
      {data.accountName ? <Muted>Default account: {data.accountName}</Muted> : null}
      {data.note ? <Muted>{data.note}</Muted> : null}
      {data.closed ? null : (
        <View style={styles.actions}>
          <Button label="Withdraw" variant="secondary" onPress={() => go("withdraw")} disabled={data.progressMinor <= 0} style={styles.flex} />
          {data.reached ? (
            <Button label="Withdraw everything" onPress={() => go("withdraw-all")} style={styles.flex} />
          ) : (
            <Button label="Deposit" onPress={() => go("deposit")} style={styles.flex} />
          )}
        </View>
      )}
      <SectionHeader title="History" />
      <MovementHistory
        items={data.movements.map((movement) => ({
          transactionId: movement.transactionId,
          label: movement.label,
          amountMinor: Math.abs(movement.signedMinor),
          tone: movement.signedMinor > 0 ? "income" : "expense",
          accountName: movement.accountName,
          occurredAt: movement.occurredAt,
          note: movement.note,
          deletable: true,
        }))}
        onDelete={(transactionId) => void deleteMovement.mutate(transactionId)}
        onEdit={(item) =>
          router.push({ pathname: "/savings-transfer", params: { txId: String(item.transactionId) } })
        }
      />
      <Muted>Deposits are shown as + to the goal; withdrawals as −.</Muted>
      <ErrorText message={deleteMovement.error ?? reopen.error ?? destroy.error} />
    </FloatingCard>
  );
}

const styles = StyleSheet.create({
  line: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", gap: spacing.md },
  amount: { fontSize: font.body, fontWeight: "700" },
  actions: { flexDirection: "row", gap: spacing.sm },
  flex: { flex: 1, paddingHorizontal: spacing.sm },
});
