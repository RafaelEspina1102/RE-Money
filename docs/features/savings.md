# Savings goals

> Behaviour reference: MoneyWallet `savings` table, `SQLDatabase.getSavings/insertSaving/deleteSaving`,
> `SavingCursorAdapter`, `SavingListFragment`, `NewEditTransactionActivity` (`TYPE_SAVING`).

## How MoneyWallet does it

- A saving has description, icon, `start_money`, `end_money` (target), a default `wallet`, optional
  `end_date`, note, and a stored `complete` flag.
- Progress = `start_money + Σ(deposits − withdrawals)`, where deposits/withdrawals are wallet
  transactions in the `system::deposit` / `system::withdraw` categories, dated on or before now.
- The card shows target, current, needed (`max(target − current, 0)`), progress bar, and
  **Deposit / Withdraw**. When nothing is needed it shows **Withdraw everything**, which withdraws the full
  amount into the wallet and marks the saving **complete**. Complete savings show no action buttons.
- Deleting a saving deletes its transactions.

## How RE-Money does it

| Aspect | RE-Money behaviour | Same as MoneyWallet? |
|---|---|---|
| Fields | Name, target, initial amount, optional target date, note, icon, optional default account. | Yes. |
| Initial amount | If > 0, an account is required and a real `savings_deposit` (−A) is recorded atomically with the goal. | Different on purpose (owner decision §2.2): `start_money` in MoneyWallet is not a transaction, so account totals would not match. |
| Progress | `Σ deposits − Σ withdrawals`, derived. Unlike MoneyWallet, future-dated movements count immediately, so a scheduled withdrawal can never exceed what the goal holds. | Mostly (date filter dropped). |
| Card | Name, target, current, remaining, progress bar, Deposit, Withdraw. | Yes. |
| Deposit / Withdraw | Floating card: amount, account (pre-filled with the goal's default account), date/time, note. Withdraw ≤ progress. | Yes. |
| Running vs Completed | **Completed** if progress ≥ target **or** the goal was closed; otherwise **Running**. A withdrawal that drops a reached-but-open goal below target moves it back to Running. | Combines MoneyWallet's flag with architecture §10.6.7. |
| Withdraw everything | On a reached goal: withdraws the whole progress to an account and sets `completed_at` (closed). Closed goals stay in Completed with no Deposit button. | Yes. |
| Records | Deposits/withdrawals show in Records as linked rows; they are not income or expense and appear in Cash flow. | Stricter (not editable from Records). |
| Delete | From the goal detail only; deletes the goal and its transactions atomically, restoring balances. | Yes. |
| Detail | Goal detail card lists deposits/withdrawals, including the initial deposit. Tap one to **edit** it or delete it; an edit or delete that would make progress negative is refused. A closed goal can be **reopened** here. | Yes. |

`completed_at` is a user action ("I closed this goal"), not a cached total, so it does not break the
"no stored derived values" rule.

## Code

`src/features/savings/**`; screen `src/app/(drawer)/savings.tsx`; modals in `src/app/(modals)/`:
`savings-goal.tsx`, `savings-transfer.tsx` (`mode=deposit|withdraw|withdraw-all`), `savings-detail.tsx`.
