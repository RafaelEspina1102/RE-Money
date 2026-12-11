import { router } from "expo-router";
import { useState } from "react";

import { useExportRecordsCsv } from "@/features/transactions/hooks/useTransactions";
import { Button, ErrorText, Muted } from "@/shared/components/controls";
import { DateField } from "@/shared/components/DateTimeField";
import { FloatingCard } from "@/shared/components/FloatingCard";
import { SelectField } from "@/shared/components/Pickers";
import { addMonths, currentPeriod, firstDayOfPeriod, lastDayOfPeriod, todayLocalDate } from "@/shared/lib/dates";

type Preset = "this-month" | "last-month" | "this-year" | "last-year" | "all" | "custom";

const PRESETS: { value: Preset; label: string }[] = [
  { value: "this-month", label: "This month" },
  { value: "last-month", label: "Last month" },
  { value: "this-year", label: "This year" },
  { value: "last-year", label: "Last year" },
  { value: "all", label: "All time" },
  { value: "custom", label: "Choose dates" },
];

function rangeOf(preset: Preset, from: string | null, to: string | null) {
  const month = currentPeriod();
  const year = Number(month.slice(0, 4));
  switch (preset) {
    case "this-month":
      return { from: firstDayOfPeriod(month), to: lastDayOfPeriod(month), label: month };
    case "last-month": {
      const last = addMonths(month, -1);
      return { from: firstDayOfPeriod(last), to: lastDayOfPeriod(last), label: last };
    }
    case "this-year":
      return { from: `${year}-01-01`, to: `${year}-12-31`, label: String(year) };
    case "last-year":
      return { from: `${year - 1}-01-01`, to: `${year - 1}-12-31`, label: String(year - 1) };
    case "all":
      return { from: "0000-01-01", to: "9999-12-31", label: "all" };
    case "custom":
      return { from: from ?? "", to: to ?? "", label: `${from ?? ""}_${to ?? ""}` };
  }
}

/** Settings → Backup → Export records (CSV): choose the dates, then share the file. */
export function CsvExportCard() {
  const exportCsv = useExportRecordsCsv();
  const [preset, setPreset] = useState<Preset>("this-month");
  const [from, setFrom] = useState<string | null>(() => firstDayOfPeriod(currentPeriod()));
  const [to, setTo] = useState<string | null>(() => todayLocalDate());

  const submit = async () => {
    const result = await exportCsv.mutate(rangeOf(preset, from, to));
    if (result.ok) router.back();
  };

  return (
    <FloatingCard
      title="Export records (CSV)"
      footer={
        <>
          <Button label="Cancel" variant="secondary" onPress={() => router.back()} />
          <Button label="Export" onPress={() => void submit()} loading={exportCsv.pending} />
        </>
      }
    >
      <SelectField label="Records from" value={preset} options={PRESETS} onChange={(value) => value && setPreset(value)} />
      {preset === "custom" ? (
        <>
          <DateField label="From" value={from} onChange={setFrom} />
          <DateField label="To" value={to} onChange={setTo} />
        </>
      ) : null}
      <Muted>
        A spreadsheet file (Excel, Google Sheets) with one row per record: date, type, category, account, amount and
        note. Signed amount is + for money in and − for money out. It can&apos;t be restored; use Export backup for that.
      </Muted>
      <ErrorText message={exportCsv.error} />
    </FloatingCard>
  );
}
