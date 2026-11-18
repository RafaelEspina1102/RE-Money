import { router } from "expo-router";
import { Plus } from "lucide-react-native";
import { type ReactNode, useState } from "react";
import { ScrollView, StyleSheet, View } from "react-native";

import { Button, EmptyState, SectionHeader, SegmentedControl } from "@/shared/components/controls";
import { SummaryStats } from "@/shared/components/SummaryStats";
import { spacing, useAppTheme } from "@/shared/theme/theme";

import { useDebtsList } from "../hooks/useDebts";
import type { DebtView } from "../services/debtService";
import { ObligationRow } from "@/shared/components/ObligationRow";
import { useSettings } from "@/providers/SettingsProvider";

function DebtList({ debts }: { debts: DebtView[] }) {
  const remindDays = useSettings().reminders.days.debt;
  return (
    <>
      {debts.map((debt) => (
        <ObligationRow
          key={debt.id}
          icon={debt.icon}
          name={debt.name}
          caption={debt.direction === "borrowed" ? "I borrowed · to pay" : "I lent · to receive"}
          totalMinor={debt.principalMinor}
          paidMinor={debt.paidMinor}
          outstandingMinor={debt.outstandingMinor}
          dueDate={debt.dueDate}
          overdue={debt.overdue}
          remindDays={remindDays}
          watch={!debt.archived}
          overpaidMinor={debt.overpaidMinor}
          tone={debt.direction === "borrowed" ? "expense" : "income"}
          actionLabel={debt.archived ? null : debt.direction === "borrowed" ? "Pay" : "Collect"}
          onAction={() => router.push({ pathname: "/payment", params: { kind: "debt", id: String(debt.id) } })}
          onPress={() => router.push({ pathname: "/debt-detail", params: { kind: "debt", id: String(debt.id) } })}
        />
      ))}
    </>
  );
}

function DebtsTab() {
  const { data } = useDebtsList();
  const { colors } = useAppTheme();
  const [showArchived, setShowArchived] = useState(false);
  return (
    <>
      <View style={{ backgroundColor: colors.surface }}>
        <SummaryStats
          stats={[
            { label: "To pay (borrowed)", minor: data?.payableMinor ?? 0, tone: "expense" },
            { label: "To receive (lent)", minor: data?.receivableMinor ?? 0, tone: "income" },
          ]}
        />
      </View>
      <View style={styles.add}>
        <Button label="Add debt" icon={<Plus size={18} color="#FFFFFF" />} onPress={() => router.push("/debt")} />
      </View>
      {data?.active.length ? (
        <DebtList debts={data.active} />
      ) : (
        <EmptyState title="No debts" message="Record money you borrowed or lent to keep track of what's left to settle." />
      )}
      {data?.archived.length ? (
        <>
          <SectionHeader
            title={`Archived (${data.archived.length})`}
            right={<Button label={showArchived ? "Hide" : "Show"} variant="ghost" onPress={() => setShowArchived(!showArchived)} />}
          />
          {showArchived ? <DebtList debts={data.archived} /> : null}
        </>
      ) : null}
    </>
  );
}

export function DebtScreen({ creditTab }: { creditTab: ReactNode }) {
  const [tab, setTab] = useState<"debt" | "credit">("debt");
  return (
    <ScrollView contentContainerStyle={styles.list}>
      <View style={styles.tabs}>
        <SegmentedControl
          options={[
            { value: "debt", label: "Debt" },
            { value: "credit", label: "Credit" },
          ]}
          value={tab}
          onChange={setTab}
        />
      </View>
      {tab === "debt" ? <DebtsTab /> : creditTab}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  list: { paddingBottom: spacing.xxl },
  tabs: { padding: spacing.lg, paddingBottom: spacing.sm },
  add: { padding: spacing.lg },
});
