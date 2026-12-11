/**
 * In-app update history (sidebar → About), newest first.
 *
 * Add an entry (and set its date) before every EAS build. Build 1, the first
 * installed build, is intentionally not listed (owner decision 2026-11-18).
 *
 * Versioning (owner decision 2026-11-18): small changes and fixes bump the last
 * number (1.0.0 → 1.0.1); a significant new feature (like recurrences or foreign
 * currencies) bumps the middle number (1.0.x → 1.1.0). Builds 2–4 were released
 * before this rule (Android reported them as 1.0.0) and were relabelled here
 * under it at the owner's request.
 */

export type ChangeType = "new" | "improved" | "fixed";

export interface UpdateEntry {
  version: string;
  /** Android `versionCode` from app.json. */
  build: number;
  /** `YYYY-MM-DD` the build was made; null until it is built. */
  date: string | null;
  changes: { type: ChangeType; text: string }[];
}

export const UPDATE_HISTORY: UpdateEntry[] = [
  {
    version: "1.8.0",
    build: 11,
    date: "2026-12-11",
    changes: [
      { type: "new", text: "Pay one expense (or receive one income) with several accounts, for example Cash and Coins: on the + screen, type the total, tap + Add another account and type its part. The first account pays the rest, and it stays one record with one category." },
      { type: "new", text: "A shared record shows its accounts in Records (\"Cash + Coins\") and each account's part when you open it. With an account filter, Expense and Income count only the part of the chosen accounts. A spreadsheet export lists one row per account." },
      { type: "new", text: "Tutorial: a new page in Records and mistakes, \"One purchase, several accounts\", with an example to tap." },
      { type: "improved", text: "Accounts: the Net worth card is now at the bottom of the list." },
    ],
  },
  {
    version: "1.7.0",
    build: 10,
    date: "2026-12-11",
    changes: [
      { type: "new", text: "Installment plans: pay a card purchase or a debt in monthly installments. Turn on Pay in installments on the + screen (when paying with a credit account), in Add/Edit credit or in Add/Edit debt, then enter the number of months, the first due date and, if there is interest, the total to pay." },
      { type: "new", text: "Each installment has its own due date and reminder. Pay and Collect are filled in with what is due, and the credit or debt shows its schedule." },
      { type: "new", text: "Interest (the total to pay minus the price) counts as an expense, a share with each payment, in the month you pay it. A card purchase still counts as an expense for its full price on the day you buy it." },
      { type: "new", text: "Upcoming (☰ menu, or All upcoming in Notifications): everything due in the next 7, 30 or 90 days, with your expected Total balance after each one and the lowest it gets." },
      { type: "new", text: "Analysis → Compare months: this month next to the previous month or the same month last year, for income, expense, net and each category, with the biggest changes first." },
      { type: "new", text: "Settings → Backup and restore → Export records (CSV): a spreadsheet of your records for a month, a year, all time or chosen dates, to open in Excel or Google Sheets." },
      { type: "new", text: "Backup reminder: the bell reminds you to export a backup 30 days after the last one. Change or turn it off in Settings → Reminders. Backup and restore shows when you last made one." },
      { type: "new", text: "Home-screen widget: add RE-Money's Balance widget to your home screen (Settings → Home-screen widget, or from the home screen's widget list). Choose whether it shows your Total balance or one or more accounts; each widget can show something different." },
      { type: "new", text: "The widget's + Expense button opens the + screen ready for an expense, on the widget's account when it shows only one. Tap anywhere else to open the app." },
      { type: "new", text: "To change what a widget shows, touch and hold it and tap the pencil, or use Change in Settings → Home-screen widget. It updates by itself when you change something in the app." },
      { type: "new", text: "Widget: Hide amounts shows •••••• instead of your balances. Tap Show on the widget to see them for 10 seconds." },
      { type: "new", text: "Records: tap 🔍 next to the filter to search all months by note, category, account, debt or savings goal, amount or date. The header shows how many records match and their Expense and Income." },
      { type: "new", text: "Records: touch and hold a record to select several (or Select all), then Delete them or change their Category, Account or Date at once. A bulk delete comes back with one Undo. Debt, credit and savings records are still changed from where they belong." },
      { type: "new", text: "Accounts: a Net worth card at the top shows what you have minus what you owe. Show breakdown lists your accounts, savings goals, money owed to you, debts to pay and credit to pay." },
      { type: "new", text: "Secured credit cards: turn on Secured card when adding a credit account (or later in its edit form), then enter the security deposit, the account you paid it from, and the credit limit the bank gave you. The deposit leaves that account and is kept in Debt as money the bank owes you, not as an expense. Record the refund there with Collect." },
      { type: "new", text: "Accounts: a secured card shows the deposit the bank still holds." },
      { type: "new", text: "Debt: filter the list by All, Borrowed, Lent or Completed (paid back or collected in full)." },
      { type: "improved", text: "Debt: completed debts move to a Completed section below the others, closed by default. Tap it to show or hide them." },
    ],
  },
  {
    version: "1.6.0",
    build: 9,
    date: "2026-12-03",
    changes: [
      { type: "new", text: "Tutorial: opens the first time you use the app and shows how it works, with examples you can tap (e.g. borrowing with or without an account). It only uses sample amounts." },
      { type: "new", text: "Settings → Tutorial: restart it any time, or open one topic: debts, credit cards, savings, budget, analysis, recurrences, reminders, records or backup." },
      { type: "improved", text: "Debts: if you pay more than you borrowed, the extra now counts as an expense (Debt interest). If you receive more than you lent, the extra counts as income (Lending interest). It shows as its own record and is included in Analysis and Budget." },
      { type: "improved", text: "This also applies to debts you already overpaid or over-collected, so the totals of those months may change." },
      { type: "fixed", text: "Editing a debt said its amount can't go below what was already paid, and Reset records only said it can't be undone. Both can be done, and the app now says so." },
    ],
  },
  {
    version: "1.5.0",
    build: 8,
    date: "2026-11-21",
    changes: [
      { type: "new", text: "Records filter: pick any accounts and categories (e.g. Salary, Gas and Food in Cash and PNB). Expense, Income and Total balance show only what you picked." },
      { type: "new", text: "Accounts: choose which accounts the Total balance, Total expenses and Total income count." },
      { type: "new", text: "Adding an income, expense or transfer shows the account's balance now and after saving, below the notes. It updates as you type the amount." },
      { type: "new", text: "Settings → Reload:reload one section or everything if a screen shows an error, without restarting the app." },
      { type: "new", text: "Recently deleted has an Archived tab. Archived accounts and categories are there instead of in Accounts and Categories. They can be restored but not deleted, so your records stay consistent." },
      { type: "improved", text: "Archived accounts are no longer counted in Total balance, and records that only use them are hidden from Records, Analysis and Budget. Debts, credits and savings still count their payments." },
      { type: "improved", text: "Settings sections are collapsed. Tap one to open it." },
      { type: "fixed", text: "Editing a recurrence no longer miscounts the account's balance in the low-balance warning." },
      { type: "fixed", text: "Empty bin left the items on screen until the app was restarted." },
    ],
  },
  {
    version: "1.4.0",
    build: 7,
    date: "2026-11-19",
    changes: [
      { type: "new", text: "Notifications: a bell at the top right lists debts, credits, savings goals and recurrences whose date is coming up. A red dot means there's something new." },
      { type: "new", text: "Choose how many days before each kind's deadline or target date to be reminded (Settings → Reminders, or in Notifications)." },
      { type: "new", text: "Phone notifications for reminders, at 9:00 AM on the reminder day. Can be turned off." },
      { type: "new", text: "Debts and credits that are due soon or overdue turn red, show how many days are left and give a little shake." },
      { type: "new", text: "Credit accounts: add a credit card in Accounts → Credit accounts with its credit limit. Its balance is the credit you have left, and it isn't counted in Total balance." },
      { type: "new", text: "Spending (expense) or transferring from a credit account adds a credit in Debt → Credit, due in a month: named after the category, or \"Transfer to <account>\". Paying it gives the credit back to the card." },
      { type: "improved", text: "Debt → Credit → Add credit now has Expense (pick a category) and Transfer (pick the account to send to), with the deadline set to a month from today." },
      { type: "improved", text: "Credit accounts can't receive income or transfers, and can't be used for debts, savings or payments." },
    ],
  },
  {
    version: "1.3.1",
    build: 6,
    date: "2026-11-18",
    changes: [
      { type: "improved", text: "Recurrences: pick the day of the month (and the month, for yearly) from a tap grid instead of a scrolling list." },
      { type: "improved", text: "About and Update history moved out of Settings into their own page in the sidebar." },
    ],
  },
  {
    version: "1.3.0",
    build: 5,
    date: "2026-11-18",
    changes: [
      { type: "new", text: "Recurrences repeat Daily, Weekly (pick the weekday), Monthly (pick a day or End of month) or Yearly (pick a month and day, or end of month)." },
      { type: "new", text: "Recurrences can repeat every N days, weeks, months or years, e.g. every 3 weeks on Monday." },
      { type: "new", text: "Accounts and Categories can be arranged: tap Arrange, then use ↑ ↓. Pickers and Budget follow your order." },
      { type: "new", text: "Motorcycle icon for categories." },
      { type: "new", text: "Update history in Settings (this page)." },
    ],
  },
  {
    version: "1.2.0",
    build: 4,
    date: "2026-11-16",
    changes: [
      { type: "new", text: "Undo bar after any delete." },
      { type: "new", text: "Recently deleted in the sidebar: deleted items stay for 2 days with Restore, Delete now and Empty bin." },
      { type: "new", text: "Reset records only can be undone for 2 days." },
      { type: "improved", text: "Debts: you can pay or collect more than what's owed (e.g. interest); the extra is shown, and Pay/Collect stays available after settling." },
      { type: "improved", text: "Debts and credits are ordered by nearest deadline, then lowest amount left." },
      { type: "improved", text: "\"Expiration date\" is now called \"Deadline\" for debts and credits." },
    ],
  },
  {
    version: "1.1.0",
    build: 3,
    date: "2026-11-15",
    changes: [
      { type: "new", text: "Recurrences in the sidebar, with Transactions and Transfer tabs: repeat every N days, monthly or yearly, with an optional end date. Due ones are added automatically when you open the app." },
      { type: "new", text: "Foreign-currency recurrences (USD, EUR, JPY, GBP, AUD, SGD, HKD, KRW, CNY, CAD), converted at each occurrence date's exchange rate." },
      { type: "new", text: "Settings → Exchange rates: daily rate updates (can be turned off), Update now, and manual rates." },
      { type: "new", text: "Settings → Start over: reset records only (keeps accounts at 0 and categories) or reset everything." },
    ],
  },
  {
    version: "1.0.1",
    build: 2,
    date: "2026-11-15",
    changes: [{ type: "fixed", text: "\"Discard changes?\" kept reappearing when cancelling a form; Discard now closes the form." }],
  },
];
