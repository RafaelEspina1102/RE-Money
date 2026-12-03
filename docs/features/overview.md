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

## Code

`src/features/analysis/services/analysisService.ts` (breakdown, cash flow, trend),
`src/features/analysis/components/{DonutChart,TrendBars}.tsx` (react-native-svg, no chart library).
