import { router } from "expo-router";
import { useState } from "react";

import { Button, ErrorText } from "@/shared/components/controls";
import { FloatingCard } from "@/shared/components/FloatingCard";
import { isDirty, useDiscardGuard } from "@/shared/hooks/useDiscardGuard";

import { useSaveWidgetConfig } from "../hooks/useWidgets";
import type { WidgetConfig } from "../services/widgetService";
import { configOf, draftOf, draftReady, WidgetChoiceFields } from "./WidgetChoiceFields";

/** Settings → Home-screen widget → Change: what one placed widget shows. */
export function WidgetCard({ widgetId, initial }: { widgetId: number; initial: WidgetConfig }) {
  const save = useSaveWidgetConfig();
  const [start] = useState(() => draftOf(initial));
  const [draft, setDraft] = useState(start);
  const { leave } = useDiscardGuard(isDirty(draft, start));

  const submit = async () => {
    const result = await save.mutate(widgetId, configOf(draft));
    if (result.ok) leave();
  };

  return (
    <FloatingCard
      title="Balance widget"
      footer={
        <>
          <Button label="Cancel" variant="secondary" onPress={() => router.back()} />
          <Button label="Save" onPress={() => void submit()} loading={save.pending} disabled={!draftReady(draft)} />
        </>
      }
    >
      <WidgetChoiceFields value={draft} onChange={setDraft} />
      <ErrorText message={save.error} />
    </FloatingCard>
  );
}
