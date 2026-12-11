# Overview (Analysis tab)

> Behaviour reference: MoneyWallet `OverviewDataLoader`, `OverviewSetting` and the period-detail screens.

## How MoneyWallet does it

- An **overview** is a date range split into periods (daily / weekly / monthly / yearly). For each period
  it sums incomes, expenses and **net incomes** (income − expense), and draws bar/line charts.
- It can be scoped to **cash flow** (incomes, expenses or net) or to **one category** (the category plus
  its children).
- Rows are excluded when unconfirmed, not counted in total, in a category with `show_report = 0`, or
  dated in the future.
- Tapping a period opens a breakdown by category for that period.

## How RE-Money does it

The Analysis tab is RE-Money's overview. It shares the Records month header (month switcher, Expense,
Income, Total Balance) and adds a mode dropdown:

| Mode | What it shows | Rows included |
|---|---|---|
| **Expense overview** | Donut + legend + breakdown (category, amount, %) for the selected month. | `type = expense` and extras paid on debts, category `show_in_reports = 1`, subcategories rolled into their parent. |
| **Income overview** | Same, for income. | `type = income` and extras received on lendings, same rules. |
| **Cash flow** | Inflow / outflow / net for the month, grouped by movement (income, expense, borrowed, lent, repaid, collected, credit paid, saved, withdrawn), transfers listed as internal. | All types. Explains that borrowing is not income and saving is not an expense. |
| **Compare** (2026-12-11) | The selected month against **Previous month** or **Same month last year**: Income, Expense and Net for both, the difference and % change ("—" when the other month is 0). Then an Expenses/Income toggle and one row per top-level category in either month, sorted by the biggest change. Tapping a row opens the category overview. A rise in expense is red, a rise in income green. | Same rows as the Expense/Income overviews (`categoryTotals` and `monthlyTotals`), so extras, interest and hidden records match. |

Below every mode, a **6-month trend** (MoneyWallet's monthly overview) ends at the selected month and
shows income, expense and net per month as bars. In Expense/Income mode, tapping a breakdown row opens a
**category overview** card: the same 6-month trend for that category including its subcategories
(MoneyWallet's category overview).

Differences from MoneyWallet, on purpose:

- Periods are calendar months only (`period = YYYY-MM`), matching Records and Budget.
- Debt, credit and savings movements never enter the income/expense donut (owner decision §2.2); they
  appear only in Cash flow. Exception (2026-12-03): what is paid or received beyond a debt's amount is an
  expense/income (see [debts.md](./debts.md#extras-owner-rule-2026-12-03)).
- Percentages use largest-remainder rounding so they add up to 100%.
- Future-dated transactions appear in their own (future) month, as they do in Records.

## Upcoming (owner request 2026-12-11)

Not in MoneyWallet. Sidebar → **Upcoming** (also **All upcoming** on the Notifications screen) lists what is
due in the next **7 / 30 / 90 days** (default 30): an **Overdue** group first, then one group per date.

| Item | Source |
|---|---|
| Recurrences | Every occurrence in the range (`listUpcomingOccurrences` in `recurrenceService.ts`, capped, honouring the end date). Foreign-currency ones use today's cached rate (≈), or "Rate unknown". |
| Debts and credits | The due date, or every installment in the range with what is still due on it. Borrowed = money out, lent = money in. |

Each item shows the **expected Total balance** after it, starting from today's Total balance (regular
accounts only): income +, expense from a regular account −, expense on a card 0 (it creates a credit),
transfer from a card to a regular account +, other transfers 0, debt or credit payment −, lent debt +.
A top card shows what comes in and goes out, and the **lowest expected balance** (red below 0).
Derived only (`src/features/upcoming/services/upcomingService.ts`), nothing stored. Tapping an item opens it.

## Net worth (owner request 2026-12-11)

Not in MoneyWallet. A card at the bottom of the **Accounts** tab (moved from the top, owner request 2026-12-11): what you have minus what you owe, as of today,
built from the totals shown elsewhere (`src/features/accounts/services/netWorthService.ts`, derived, nothing stored).
**Show breakdown** lists the parts; each line except Accounts opens where it comes from.

| Part | Source |
|---|---|
| + Accounts | Total balance: active regular accounts (the Accounts filter doesn't apply). |
| + Savings goals | Money kept in goals (`getSavingsList().totalSavedMinor`); it has left the accounts. |
| + Owed to you | Lent debts still to collect, incl. secured-card deposits (`receivableMinor`). |
| − Debts to pay | Borrowed debts still to pay, incl. installment interest (`payableMinor`). |
| − Credit to pay | Credits still to pay (`getCreditsList().outstandingMinor`). |

Credit accounts' available credit is not counted (it isn't the user's money). Archived accounts, debts,
credits and goals are left out, as in every other total. Red when below 0.

## Code

`src/features/analysis/services/analysisService.ts` (breakdown, cash flow, trend, `getMonthComparison`),
`src/features/analysis/components/{DonutChart,TrendBars}.tsx` (react-native-svg, no chart library).
