import { getCreditsList } from "../../credits/services/creditService";
import { getDebtsList } from "../../debts/services/debtService";
import { getSavingsList } from "../../savings/services/savingsService";
import { getAccountsList } from "./accountService";

export type NetWorthPartKey = "accounts" | "savings" | "owed" | "debts" | "credits";

export interface NetWorthPart {
  key: NetWorthPartKey;
  label: string;
  /** Signed: + adds to net worth, − takes away. */
  signedMinor: number;
}

export interface NetWorth {
  totalMinor: number;
  parts: NetWorthPart[];
}

/**
 * What you have minus what you owe, as of today, from the same totals shown
 * elsewhere: Total balance (regular accounts), money kept in savings goals,
 * money lent to others (incl. security deposits), minus debts to pay (incl.
 * installment interest) and credits to pay. Credit accounts' available credit
 * isn't counted (it isn't yours), nor are archived accounts, debts, credits or goals.
 */
export function getNetWorth(): NetWorth {
  const accounts = getAccountsList().active.reduce((sum, account) => sum + account.balanceMinor, 0);
  const debts = getDebtsList();
  const parts: NetWorthPart[] = [
    { key: "accounts", label: "Accounts", signedMinor: accounts },
    { key: "savings", label: "Savings goals", signedMinor: getSavingsList().totalSavedMinor },
    { key: "owed", label: "Owed to you", signedMinor: debts.receivableMinor },
    { key: "debts", label: "Debts to pay", signedMinor: -debts.payableMinor },
    { key: "credits", label: "Credit to pay", signedMinor: -getCreditsList().outstandingMinor },
  ];
  return { totalMinor: parts.reduce((sum, part) => sum + part.signedMinor, 0), parts };
}
