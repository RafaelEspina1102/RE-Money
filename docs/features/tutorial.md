# Tutorial

> Owner request 2026-12-03. Not in MoneyWallet (it only asks "new here, or restore a backup?").

## Decisions

| # | Question | Decision |
|---|---|---|
| 1 | Style | Full-screen pages with examples to tap. Choosing an option shows what happens to accounts, Records and totals. Sample amounts only; nothing is written to the ledger (ADR-015 still holds). |
| 2 | Length | Basics first (5 pages plus "You're ready"), then a list of topics to open now or later. |
| 3 | When it opens by itself | Only in an empty app: a new install, or after *Reset everything*. Phones that already had data open it from Settings. |
| 4 | Restart | Settings → Tutorial → **Restart tutorial** clears the topic ticks and opens page one. Single topics can be opened there too. |

## Rules

- **Pending** = `app_settings.onboarding_complete` isn't `"true"` **and** every user table is empty (`countRows`). So a
  restored backup or an older install that still says `"false"` never triggers it.
- Leaving the basics in any way (Skip, Done, "Add your first account", Android back) sets it to `"true"`. If the app is
  killed halfway, the tutorial opens again next time, as long as the app is still empty.
- `TutorialLauncher` (in Records) opens it only while Records is focused, once per pending period. Closing the tutorial
  focuses Records just before the flag is saved, so without that guard it would open again.
- A topic is ticked when its last page is reached (`app_settings.tutorial_topics_done`, comma-separated IDs).
- Android's notification permission prompt waits until the tutorial isn't pending (`ReminderNotifier`).
- Amounts in `content.ts` are whole units, shown in the user's currency. In text, write `{1000}`.

## Keeping it true

`src/features/tutorial/content.ts` describes what other features do. **When a feature's behaviour, button name or
place changes, update its page in the same task.** The example effects are structured data (`balance`, `record`,
`total`, `same`…), so they can be checked by running each option with the real services on an in-memory database. That
was done for all of them on 2026-12-03; no automated test is in the repo yet.

## Code

`src/features/tutorial/**`; route `src/app/(modals)/tutorial.tsx` (`topic` param; none = basics).
