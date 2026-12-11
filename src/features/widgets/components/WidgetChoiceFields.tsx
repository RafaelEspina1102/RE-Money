import { Check } from "lucide-react-native";
import { Pressable, StyleSheet, Text, View } from "react-native";

import { useAccountOptions } from "@/features/accounts/hooks/useAccounts";
import { IconBadge } from "@/shared/components/AppIcon";
import { Muted, SegmentedControl, SwitchRow } from "@/shared/components/controls";
import { useFormatMoney } from "@/shared/components/MoneyText";
import { font, radius, spacing, useAppTheme } from "@/shared/theme/theme";

import { REVEAL_SECONDS, type WidgetConfig } from "../services/widgetService";

/** The form's state: chosen accounts are kept while "Total balance" is selected. */
export interface WidgetDraft {
  mode: WidgetConfig["mode"];
  accountIds: number[];
  hideAmounts: boolean;
}

export const NEW_DRAFT: WidgetDraft = { mode: "total", accountIds: [], hideAmounts: false };

export const draftOf = (config: WidgetConfig): WidgetDraft => ({
  mode: config.mode,
  accountIds: config.mode === "accounts" ? config.accountIds : [],
  hideAmounts: config.hideAmounts,
});

export const configOf = (draft: WidgetDraft): WidgetConfig =>
  draft.mode === "accounts"
    ? { mode: "accounts", accountIds: draft.accountIds, hideAmounts: draft.hideAmounts }
    : { mode: "total", hideAmounts: draft.hideAmounts };

export const draftReady = (draft: WidgetDraft) => draft.mode === "total" || draft.accountIds.length > 0;

const MODES = [
  { value: "total" as const, label: "Total balance" },
  { value: "accounts" as const, label: "Accounts" },
];

/** What a balance widget shows: the Total balance, or one or more accounts, and whether amounts are hidden. */
export function WidgetChoiceFields({ value, onChange }: { value: WidgetDraft; onChange: (draft: WidgetDraft) => void }) {
  const { colors } = useAppTheme();
  const formatMoney = useFormatMoney();
  const { data: accounts } = useAccountOptions();
  const toggle = (id: number) =>
    onChange({
      ...value,
      accountIds: value.accountIds.includes(id) ? value.accountIds.filter((item) => item !== id) : [...value.accountIds, id],
    });

  return (
    <>
      <SegmentedControl options={MODES} value={value.mode} onChange={(mode) => onChange({ ...value, mode })} />
      {value.mode === "total" ? (
        <Muted>The same Total balance as in the app: all your regular accounts. Credit cards aren&apos;t included.</Muted>
      ) : (
        <>
          <View style={[styles.list, { borderColor: colors.border }]}>
            {(accounts ?? []).map((account) => {
              const checked = value.accountIds.includes(account.id);
              return (
                <Pressable
                  key={account.id}
                  accessibilityRole="checkbox"
                  accessibilityState={{ checked }}
                  accessibilityLabel={account.name}
                  onPress={() => toggle(account.id)}
                  style={styles.row}
                >
                  <IconBadge name={account.icon} color={account.color} size={32} />
                  <View style={{ flex: 1 }}>
                    <Text style={{ color: colors.text, fontSize: font.body }}>{account.name}</Text>
                    <Text style={{ color: colors.textMuted, fontSize: font.small }}>
                      {formatMoney(account.balanceMinor)}
                      {account.kind === "credit" ? " available credit" : ""}
                    </Text>
                  </View>
                  <View
                    style={[
                      styles.checkbox,
                      {
                        borderColor: checked ? colors.primary : colors.border,
                        backgroundColor: checked ? colors.primary : "transparent",
                      },
                    ]}
                  >
                    {checked ? <Check size={16} color={colors.onPrimary} /> : null}
                  </View>
                </Pressable>
              );
            })}
          </View>
          <Muted>
            {value.accountIds.length > 1
              ? "The widget shows their total and each balance. Credit cards are listed but not added to the total."
              : "Choose one or more. With one account, + Expense starts on it."}
          </Muted>
        </>
      )}
      <SwitchRow
        label="Hide amounts"
        description={`Shows •••••• on your home screen. Tap Show on the widget to see the amounts for ${REVEAL_SECONDS} seconds.`}
        value={value.hideAmounts}
        onChange={(hideAmounts) => onChange({ ...value, hideAmounts })}
      />
    </>
  );
}

const styles = StyleSheet.create({
  list: { borderWidth: StyleSheet.hairlineWidth, borderRadius: radius.md, overflow: "hidden" },
  row: { flexDirection: "row", alignItems: "center", gap: spacing.md, paddingHorizontal: spacing.md, minHeight: 56 },
  checkbox: {
    width: 24,
    height: 24,
    borderRadius: 6,
    borderWidth: 2,
    alignItems: "center",
    justifyContent: "center",
  },
});
