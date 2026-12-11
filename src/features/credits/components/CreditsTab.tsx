import { router } from "expo-router";
import { Plus } from "lucide-react-native";
import { useState } from "react";
import { StyleSheet, View } from "react-native";

import { ObligationRow } from "@/shared/components/ObligationRow";
import { useSettings } from "@/providers/SettingsProvider";
import { Button, EmptyState, SectionHeader } from "@/shared/components/controls";
import { SummaryStats } from "@/shared/components/SummaryStats";
import { spacing, useAppTheme } from "@/shared/theme/theme";

import { useCreditsList } from "../hooks/useCredits";
import type { CreditView } from "../services/creditService";

function CreditList({ credits }: { credits: CreditView[] }) {
  const remindDays = useSettings().reminders.days.credit;
  return (
    <>
      {credits.map((credit) => (
        <ObligationRow
          key={credit.id}
          icon={credit.icon}
          name={credit.name}
          caption={credit.accountName ? `${credit.accountName} · to pay` : "Credit · to pay"}
          totalMinor={credit.totalMinor}
          paidMinor={credit.paidMinor}
          installment={credit.plan}
          outstandingMinor={credit.outstandingMinor}
          dueDate={credit.dueDate}
          overdue={credit.overdue}
          remindDays={remindDays}
          watch={!credit.archived}
          tone="expense"
          actionLabel={credit.archived ? null : "Pay"}
          onAction={() => router.push({ pathname: "/payment", params: { kind: "credit", id: String(credit.id) } })}
          onPress={() => router.push({ pathname: "/debt-detail", params: { kind: "credit", id: String(credit.id) } })}
        />
      ))}
    </>
  );
}

export function CreditsTab() {
  const { data } = useCreditsList();
  const { colors } = useAppTheme();
  const [showArchived, setShowArchived] = useState(false);
  return (
    <>
      <View style={{ backgroundColor: colors.surface }}>
        <SummaryStats stats={[{ label: "Credit to pay", minor: data?.outstandingMinor ?? 0, tone: "expense" }]} />
      </View>
      <View style={styles.add}>
        <Button label="Add credit" icon={<Plus size={18} color="#FFFFFF" />} onPress={() => router.push("/credit")} />
      </View>
      {data?.active.length ? (
        <CreditList credits={data.active} />
      ) : (
        <EmptyState title="No credits" message="Add a credit card bill or other amount you need to pay off." />
      )}
      {data?.archived.length ? (
        <>
          <SectionHeader
            title={`Archived (${data.archived.length})`}
            right={<Button label={showArchived ? "Hide" : "Show"} variant="ghost" onPress={() => setShowArchived(!showArchived)} />}
          />
          {showArchived ? <CreditList credits={data.archived} /> : null}
        </>
      ) : null}
    </>
  );
}

const styles = StyleSheet.create({ add: { padding: spacing.lg } });
