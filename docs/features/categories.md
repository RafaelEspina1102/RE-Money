# Categories

> Behaviour reference: MoneyWallet `categories` table, `SQLDatabase.insertCategory/updateCategory/deleteCategory`,
> `SystemCategory.java`.

## How MoneyWallet does it

- Columns: `name`, `icon` (colour + glyph), `type` (income / expense / system), `parent`, `show_report`,
  `index` (sort order).
- **One level of nesting.** A child must have the same type as its parent; a child cannot itself be a
  parent ("hierarchy not supported").
- **System categories** (transfer, transfer tax, debt, credit, paid debt, paid credit, tax, saving
  deposit, saving withdraw) are created automatically and cannot be edited or deleted.
- `show_report = 0` hides a category from the Overview charts without touching balances.
- Delete is refused when the category has children, is a system category, or is used by a transaction,
  model, recurrence or budget.
- Overview and budgets for a parent include the transactions of its children.

## How RE-Money does it

| Aspect | RE-Money behaviour | Same as MoneyWallet? |
|---|---|---|
| Kind | `income` or `expense`, chosen on create, immutable afterwards. | Yes (type is not editable once used). |
| Subcategories | Optional `parent_id`. Parent must be an active, top-level category of the same kind. A category that has children cannot be given a parent. | Yes. |
| System categories | None. Transfers, debt, credit and savings are identified by `transactions.type`. | Different on purpose: no hidden rows to protect. |
| Show in analysis | `show_in_reports` (default on). Off = excluded from the Analysis donut, breakdown and trend. Records, balances and budgets still count it. | Yes. |
| Icon / colour | Lucide icon key + a colour from the palette (includes a motorcycle, `motorbike`). | Yes (different icon set). |
| Sort | `sort_order`, then name. Income section first, then expense; children listed under their parent. **Arrange** mode (↑ ↓) reorders siblings: top-level categories of a kind together, subcategories within their parent. Pickers and Budget follow it; Analysis sorts by amount. | Yes (MoneyWallet has a category sort screen). |
| Delete | Hard delete only when unused (no transactions, budgets, or children). Otherwise **archive**: hidden from pickers, kept on history. Archiving a parent archives nothing else; its children stay usable. Archived categories are listed (Restore only) in Recently deleted → Archived. | MoneyWallet refuses; RE-Money archives instead (architecture §4.8). |
| Roll-up | Analysis and budgets roll a child's amounts into its parent. | Yes. |

## Screens

Categories tab: header (all-time total balance, total expense, total income) → Income categories →
Expense categories → `+ Add category`. The add/edit floating card has `Income | Expense` toggle (create
only), name, optional parent, icon grid, colour row, "Show in analysis" switch, and Delete/Archive.

## Code

`src/features/categories/{repositories,services,hooks,components}`; table `src/db/schema/categories.ts`.
