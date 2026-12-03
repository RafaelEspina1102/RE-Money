import { useState } from "react";
import { StyleSheet, Text, View } from "react-native";

import { BalancePreview } from "@/shared/components/BalancePreview";
import { Card, Muted, SegmentedControl } from "@/shared/components/controls";
import { MoneyText } from "@/shared/components/MoneyText";
import { font, radius, spacing, useAppTheme } from "@/shared/theme/theme";

import { type Effect, type EffectTone, type Metric, METRICS, type TutorialExample } from "../content";
import { useSampleMinor, useSampleText } from "../hooks/useSampleText";

const METRIC_TONE: Partial<Record<Metric, EffectTone>> = { expense: "expense", income: "income" };

/** A made-up situation with choices; shows what each choice does. Never touches real data. */
export function TutorialExampleCard({ example }: { example: TutorialExample }) {
  const { colors } = useAppTheme();
  const sampleText = useSampleText();
  const [selected, setSelected] = useState(example.options[0].id);
  const option = example.options.find((candidate) => candidate.id === selected) ?? example.options[0];
  return (
    <Card style={styles.card}>
      <Text style={[styles.heading, { color: colors.primary }]}>EXAMPLE</Text>
      <Text style={[styles.situation, { color: colors.text }]}>{sampleText(example.situation)}</Text>
      {example.options.length > 1 ? (
        <SegmentedControl<string>
          options={example.options.map(({ id, label }) => ({ value: id, label: sampleText(label) }))}
          value={option.id}
          onChange={setSelected}
        />
      ) : null}
      <Effects effects={option.effects} />
      {option.note ? <Text style={[styles.note, { color: colors.text }]}>{sampleText(option.note)}</Text> : null}
    </Card>
  );
}

function Effects({ effects }: { effects: Effect[] }) {
  const { colors } = useAppTheme();
  const toMinor = useSampleMinor();
  const balances = effects.filter((effect) => effect.kind === "balance");
  const records = effects.filter((effect) => effect.kind === "record");
  const noRecord = effects.some((effect) => effect.kind === "noRecord");
  return (
    <View style={styles.effects} accessibilityLiveRegion="polite">
      <BalancePreview
        wrap
        rows={balances.map(({ account, before, after }, index) => ({
          accountId: index,
          accountName: account.name,
          icon: account.icon,
          color: account.color,
          currentMinor: toMinor(before),
          afterMinor: toMinor(after),
          credit: account.credit,
        }))}
      />
      {records.length > 0 || noRecord ? (
        <View style={[styles.records, { borderColor: colors.border }]}>
          <Text style={[styles.heading, { color: colors.textMuted }]}>ADDED TO RECORDS</Text>
          {noRecord ? <Muted>Nothing</Muted> : null}
          {records.map((record) => (
            <View key={record.title} style={styles.line}>
              <View style={styles.flex}>
                <Text style={[styles.value, { color: colors.text }]}>{record.title}</Text>
                <Muted>{record.detail}</Muted>
              </View>
              {record.tone === "neutral" ? (
                <MoneyText minor={toMinor(record.amount)} tone="neutral" sign={record.unsigned ? "auto" : "always"} style={styles.value} />
              ) : (
                <MoneyText minor={toMinor(record.amount)} tone={record.tone} style={styles.value} />
              )}
            </View>
          ))}
        </View>
      ) : null}
      {effects.map((effect, index) => {
        if (effect.kind === "total") {
          return (
            <Line key={index} label={METRICS[effect.metric]}>
              <MoneyText minor={toMinor(effect.amount)} tone={METRIC_TONE[effect.metric] ?? "plain"} style={styles.value} />
            </Line>
          );
        }
        if (effect.kind === "value") {
          return (
            <Line key={index} label={effect.label}>
              <MoneyText minor={toMinor(effect.amount)} tone={effect.tone ?? "plain"} sign="never" style={styles.value} />
            </Line>
          );
        }
        if (effect.kind === "same" || effect.kind === "text") {
          return (
            <Line key={index} label={effect.kind === "same" ? METRICS[effect.metric] : effect.label}>
              <Text style={[styles.value, styles.text, { color: effect.kind === "same" ? colors.textMuted : colors.text }]}>
                {effect.kind === "same" ? "No change" : effect.text}
              </Text>
            </Line>
          );
        }
        return null;
      })}
    </View>
  );
}

function Line({ label, children }: { label: string; children: React.ReactNode }) {
  const { colors } = useAppTheme();
  return (
    <View style={styles.line} accessible>
      <Text style={[styles.label, { color: colors.textMuted }]}>{label}</Text>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { gap: spacing.md, alignSelf: "stretch" },
  heading: { fontSize: 11, fontWeight: "800", letterSpacing: 0.8 },
  situation: { fontSize: font.body, fontWeight: "600" },
  effects: { gap: spacing.sm },
  records: { borderWidth: StyleSheet.hairlineWidth, borderRadius: radius.md, padding: spacing.md, gap: spacing.xs },
  line: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: spacing.md },
  flex: { flex: 1 },
  label: { flexShrink: 1, fontSize: font.body },
  value: { fontSize: font.body, fontWeight: "700" },
  text: { flexShrink: 1, textAlign: "right" },
  note: { fontSize: font.body },
});
