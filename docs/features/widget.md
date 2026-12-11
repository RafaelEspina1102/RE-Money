# Home-screen widget

Not in MoneyWallet. Owner request 2026-12-11: a home-screen widget showing a balance (the Total balance, or one or more
accounts the user picks) and a quick way to add an expense. Android only.

## Behaviour

| Rule | Behaviour |
|---|---|
| Adding | From the launcher's widget list (RE-Money → **Balance**, 4×2 cells, resizable), or Settings → Home-screen widget → **Add widget to home screen** (`requestPinWidget`; if the launcher can't, the steps are shown). Android then opens the setup screen. |
| Choice | Per widget: **Total balance** (default) or **Accounts** (one or more, regular and credit). Each placed widget has its own. Change it with the widget's pencil (touch and hold), or Settings → Home-screen widget → **Change**. Cancelling the first setup removes the widget (Android's rule). |
| Total balance | Same figure as the app: active regular accounts as of today. Credit accounts excluded. |
| One account | Its name and balance; a credit account shows its available credit ("Available credit"). |
| Several accounts | Headline = total of the chosen regular accounts ("Credit cards not included" when cards are chosen too), or the available credit when only cards are chosen. One line per account below, as many as fit, then "+N more". |
| Removed accounts | Chosen accounts deleted or archived later are skipped; if none are left the widget shows the Total balance with "The chosen accounts were removed". |
| + Expense | Opens `remoney://transaction` (the + screen, Expense selected). With exactly one account chosen, `?accountId=N` starts the form on it (if still active); otherwise the last used account, as usual. The root layout's `unstable_settings.anchor = "(drawer)"` puts the app underneath, so closing the + screen goes back into the app. |
| Rest of the widget | Opens the app (`OPEN_APP`). |
| Theme | Follows the app's Appearance setting; "Follow the phone" gives the launcher both light and dark images. |
| Hide amounts | Per widget, off by default (owner request 2026-12-11). Every amount shows as `••••••` (same length for any balance; negative amounts aren't coloured red, so nothing leaks); names, captions and + Expense stay. A **Show** chip next to the title reveals the amounts for 10 s (`REVEAL_SECONDS`), then they hide again; while shown it reads **Hide**. |

## Freshness

Balances are derived, never stored for the widget. The widget is an image redrawn:
- by the app after every database change (`WidgetUpdater`, debounced 1 s), when the app comes to the front, and on
  Settings → Reload → Home-screen widget;
- by Android when the widget is added or resized, and **hourly** (`updatePeriodMillis`), through the headless
  `widgetTaskHandler`, which runs `initializeDatabase()` first (safe to share with the app; it also applies pending
  migrations). The hourly refresh covers records dated in the future becoming part of "as of today".
- on **Show** (`clickAction` `REVEAL_AMOUNTS`): the handler draws the amounts, waits 10 s, and draws the widget hidden
  again; **Hide** (`HIDE_AMOUNTS`) draws it hidden at once. Each tap is its own background task (max 30 s, run in
  parallel). Every other redraw follows the setting, so if Android stops a task early, the amounts hide at the next one.

## Storage

`app_settings` key `widget_<Android widget id>` = `{"mode":"total","hideAmounts":false}` or
`{"mode":"accounts","accountIds":[…],"hideAmounts":true}` (a missing `hideAmounts` reads as false). Device
state, not a record: no bin entry, and it isn't deleted when the widget is removed (Android doesn't reuse widget ids).
It travels in backups with the other settings; a restored id that doesn't match a widget on this phone is ignored.
"Start over → everything" clears it (widgets fall back to the Total balance).

## Code

`index.ts` (entry: registers the task handler and setup screen), `src/features/widgets/**`, `src/providers/WidgetUpdater.tsx`,
`src/providers/DatabaseGate.tsx`, route `src/app/(modals)/widget.tsx`, `app.json` → `react-native-android-widget` plugin
(`widgets[0].name` must equal `BALANCE_WIDGET`). Needs a new native build (EAS); Expo Go can't show it.
