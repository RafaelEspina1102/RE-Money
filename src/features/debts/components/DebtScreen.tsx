import { router } from "expo-router";
import { Plus } from "lucide-react-native";
import { type ReactNode, useState } from "react";
import { ScrollView, StyleSheet, View } from "react-native";

import {
  Button,
  CollapsibleSection,
  EmptyState,
  Muted,
  SectionHeader,
  SegmentedControl,
} from "@/shared/components/controls";
import { SummaryStats } from "@/shared/components/SummaryStats";
import { spacing, useAppTheme } from "@/shared/theme/theme";

import type { DebtDirection } from "@/db/schema";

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
          totalMinor={debt.totalMinor}
          paidMinor={debt.paidMinor}
          installment={debt.plan}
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

type DebtFilter = "all" | DebtDirection | "completed";

const EMPTY_LIST: Record<DebtFilter, string> = {
  all: "Nothing left to settle.",
  borrowed: "Nothing left to pay.",
  lent: "Nothing left to receive.",
  completed: "No completed debts yet.",
};

/**
 * Debt tab: filter All / Borrowed / Lent / Completed. Open debts first, then a
 * collapsed "Completed" section (nothing left to pay or receive), then Archived.
 * The Completed filter lists only completed debts, open.
 */
function DebtsTab() {
  const { data } = useDebtsList();
  const { colors } = useAppTheme();
  const [showArchived, setShowArchived] = useState(false);
  const [filter, setFilter] = useState<DebtFilter>("all");
  const completedOnly = filter === "completed";
  const matches = (debt: DebtView) =>
    filter === "all" || (completedOnly ? debt.settled : debt.direction === filter);
  const active = (data?.active ?? []).filter(matches);
  const open = completedOnly ? active : active.filter((debt) => !debt.settled);
  const settled = completedOnly ? [] : active.filter((debt) => debt.settled);
  const archived = (data?.archived ?? []).filter(matches);
  const hasAny = (data?.active.length ?? 0) + (data?.archived.length ?? 0) > 0;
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
      {hasAny ? (
        <View style={styles.filter}>
          <SegmentedControl<DebtFilter>
            options={[
              { value: "all", label: "All" },
              { value: "borrowed", label: "Borrowed" },
              { value: "lent", label: "Lent" },
              { value: "completed", label: "Completed" },
            ]}
            value={filter}
            onChange={setFilter}
          />
        </View>
      ) : null}
      {!hasAny ? (
        <EmptyState title="No debts" message="Record money you borrowed or lent to keep track of what's left to settle." />
      ) : open.length ? (
        <DebtList debts={open} />
      ) : (
        <Muted style={styles.nothingOpen}>{EMPTY_LIST[filter]}</Muted>
      )}
      {settled.length ? (
        <CollapsibleSection
          title={`Completed (${settled.length})`}
          summary="Paid back or collected in full. You can still open them or record an extra."
        >
          <DebtList debts={settled} />
        </CollapsibleSection>
      ) : null}
      {archived.length ? (
        <>
          <SectionHeader
            title={`Archived (${archived.length})`}
            right={<Button label={showArchived ? "Hide" : "Show"} variant="ghost" onPress={() => setShowArchived(!showArchived)} />}
          />
          {showArchived ? <DebtList debts={archived} /> : null}
        </>
      ) : null}
    </>
  );
}

export function DebtScreen({ creditTab, initialTab = "debt" }: { creditTab: ReactNode; initialTab?: "debt" | "credit" }) {
  const [tab, setTab] = useState<"debt" | "credit">(initialTab);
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
  add: { padding: spacing.lg, paddingBottom: spacing.sm },
  filter: { paddingHorizontal: spacing.lg, paddingBottom: spacing.sm },
  nothingOpen: { paddingHorizontal: spacing.lg, paddingVertical: spacing.md, textAlign: "center" },
});
