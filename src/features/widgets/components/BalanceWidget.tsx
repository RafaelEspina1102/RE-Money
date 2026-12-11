"use no memo";
// react-native-android-widget calls these components as plain functions to build the
// widget image; the React Compiler would add hooks to them and break that.

import { FlexWidget, TextWidget } from "react-native-android-widget";

import { formatMoney } from "@/shared/lib/money";
import { PALETTES } from "@/shared/theme/theme";

import { type BalanceWidgetData, WIDGET_ACTIONS, type WidgetAccountLine } from "../services/widgetService";

type Hex = `#${string}`;

/** Widget colours must be #RRGGBB; anything else (an old stored colour) falls back to grey. */
function hex(color: string, fallback: Hex = "#90A4AE"): Hex {
  return /^#[0-9a-fA-F]{6}$/.test(color) ? (color as Hex) : fallback;
}

const LINE_HEIGHT = 22;

/** Shown instead of every amount while they are hidden; the same length for any balance. */
const MASK = "••••••";

export interface BalanceWidgetProps {
  data: BalanceWidgetData;
  /** Widget size in dp, from WidgetInfo. */
  width: number;
  height: number;
  /** The phone's text size setting (1 = default). */
  fontScale: number;
  dark: boolean;
  /** Hidden amounts are shown for now (the Show button was tapped). */
  revealed: boolean;
}

function AccountLine({
  line,
  data,
  colors,
  hidden,
}: {
  line: WidgetAccountLine;
  data: BalanceWidgetData;
  colors: typeof PALETTES.light;
  hidden: boolean;
}) {
  return (
    <FlexWidget
      style={{ width: "match_parent", height: LINE_HEIGHT, flexDirection: "row", alignItems: "center", flexGap: 8 }}
    >
      <FlexWidget style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: hex(line.color) }} />
      <FlexWidget style={{ flex: 1 }}>
        <TextWidget text={line.name} maxLines={1} truncate="END" style={{ fontSize: 13, color: hex(colors.text) }} />
      </FlexWidget>
      <TextWidget
        text={`${hidden ? MASK : formatMoney(line.balanceMinor, data.currency)}${line.credit ? " avail." : ""}`}
        maxLines={1}
        style={{
          fontSize: 13,
          fontWeight: "600",
          color: hex(!hidden && line.balanceMinor < 0 ? colors.expense : colors.text),
        }}
      />
    </FlexWidget>
  );
}

function QuickAdd({ data, colors, wide }: { data: BalanceWidgetData; colors: typeof PALETTES.light; wide: boolean }) {
  const uri =
    data.quickAddAccountId === null
      ? "remoney://transaction"
      : `remoney://transaction?accountId=${data.quickAddAccountId}`;
  return (
    <FlexWidget
      clickAction="OPEN_URI"
      clickActionData={{ uri }}
      accessibilityLabel="Add an expense"
      style={{
        width: wide ? "match_parent" : "wrap_content",
        flexDirection: "row",
        justifyContent: "center",
        alignItems: "center",
        backgroundColor: hex(colors.primary),
        borderRadius: 999,
        paddingHorizontal: 14,
        paddingVertical: 8,
        marginTop: wide ? 8 : 0,
      }}
    >
      <TextWidget text="+ Expense" style={{ fontSize: 14, fontWeight: "700", color: hex(colors.onPrimary) }} />
    </FlexWidget>
  );
}

/** Hide amounts: "Show" reveals them for a few seconds (handled in `widgetTaskHandler`), "Hide" hides them again. */
function AmountsToggle({ revealed, colors }: { revealed: boolean; colors: typeof PALETTES.light }) {
  return (
    <FlexWidget
      clickAction={revealed ? WIDGET_ACTIONS.hide : WIDGET_ACTIONS.reveal}
      accessibilityLabel={revealed ? "Hide amounts" : "Show amounts"}
      style={{ paddingHorizontal: 8, paddingVertical: 2, borderRadius: 999, backgroundColor: hex(colors.surfaceAlt) }}
    >
      <TextWidget
        text={revealed ? "Hide" : "Show"}
        style={{ fontSize: 12, fontWeight: "700", color: hex(colors.primary) }}
      />
    </FlexWidget>
  );
}

/**
 * The home-screen widget: a balance (Total balance, one account, or several with a line
 * each) and a + Expense button that opens the + screen. Tapping elsewhere opens the app.
 * With Hide amounts on, every amount is •••••• until Show is tapped.
 */
export function BalanceWidget({ data, width, height, fontScale, dark, revealed }: BalanceWidgetProps) {
  const colors = dark ? PALETTES.dark : PALETTES.light;
  const hidden = data.hideAmounts && !revealed;
  const amount = hidden ? MASK : formatMoney(data.amountMinor, data.currency);
  const narrow = width < 230;
  const scale = Math.max(1, fontScale);

  // Fit as many account lines as the height allows; the rest become "+N more".
  const header = (data.caption ? 70 : 54) * scale;
  const button = narrow ? 44 : 0;
  const room = Math.max(0, Math.floor((height - 28 - header - button) / (LINE_HEIGHT * scale)));
  let lines = data.lines;
  let more = 0;
  if (lines.length > room) {
    const keep = Math.max(0, room - 1);
    more = lines.length - keep;
    lines = lines.slice(0, keep);
  }

  return (
    <FlexWidget
      clickAction="OPEN_APP"
      accessibilityLabel={hidden ? `${data.title}: amounts hidden` : `${data.title}: ${amount}`}
      style={{
        width: "match_parent",
        height: "match_parent",
        flexDirection: "column",
        backgroundColor: hex(colors.surface),
        borderRadius: 20,
        padding: 14,
      }}
    >
      <FlexWidget style={{ width: "match_parent", flexDirection: "row", alignItems: "center", flexGap: 8 }}>
        <FlexWidget style={{ flex: 1, flexDirection: "column" }}>
          <FlexWidget style={{ width: "match_parent", flexDirection: "row", alignItems: "center", flexGap: 6 }}>
            <FlexWidget style={{ flex: 1 }}>
              <TextWidget
                text={data.title}
                maxLines={1}
                truncate="END"
                style={{ fontSize: 13, color: hex(colors.textMuted) }}
              />
            </FlexWidget>
            {data.hideAmounts ? <AmountsToggle revealed={revealed} colors={colors} /> : null}
          </FlexWidget>
          <TextWidget
            text={amount}
            maxLines={1}
            style={{
              fontSize: 26,
              fontWeight: "700",
              color: hex(!hidden && data.amountMinor < 0 ? colors.expense : colors.text),
            }}
          />
          {data.caption ? (
            <TextWidget
              text={data.caption}
              maxLines={1}
              truncate="END"
              style={{ fontSize: 12, color: hex(colors.textMuted) }}
            />
          ) : null}
        </FlexWidget>
        {narrow ? null : <QuickAdd data={data} colors={colors} wide={false} />}
      </FlexWidget>
      {lines.length > 0 ? (
        <FlexWidget style={{ width: "match_parent", flexDirection: "column", marginTop: 6 }}>
          {lines.map((line) => (
            <AccountLine key={line.id} line={line} data={data} colors={colors} hidden={hidden} />
          ))}
        </FlexWidget>
      ) : null}
      {more > 0 ? (
        <TextWidget text={`+${more} more`} style={{ fontSize: 12, color: hex(colors.textMuted) }} />
      ) : null}
      {narrow ? <QuickAdd data={data} colors={colors} wide /> : null}
    </FlexWidget>
  );
}
