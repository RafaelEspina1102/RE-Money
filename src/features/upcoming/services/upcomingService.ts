import { parseLocalDate, toLocalDate, todayLocalDate } from "@/shared/lib/dates";
import type { PlanView } from "@/shared/lib/installments";

import { getAccountsList } from "../../accounts/services/accountService";
import { getCreditsList } from "../../credits/services/creditService";
import { getDebtsList } from "../../debts/services/debtService";
import { listUpcomingOccurrences } from "../../recurrences/services/recurrenceService";

/**
 * Upcoming bills (owner request 2026-12-11): what is due in the next N days, and what
 * Total balance would be after each item if everything happens as planned. Read-only;
 * composes the debt, credit and recurrence services.
 */

export type UpcomingKind = "recurrence" | "debt" | "credit";

export interface UpcomingItem {
  key: string;
  kind: UpcomingKind;
  /** Recurrence, debt or credit ID (what tapping opens). */
  id: number;
  date: string;
  overdue: boolean;
  title: string;
  subtitle: string;
  icon: string;
  color: string;
  /** What is due / expected; null when a foreign amount has no rate yet. */
  amountMinor: number | null;
  approximate: boolean;
  /** Change to Total balance (regular accounts): + in, − out, 0 when it moves no cash (card spending, transfers). */
  effectMinor: number;
  tone: "income" | "expense" | "neutral";
  /** Total balance after this item, if everything before it happens too. */
  balanceAfterMinor: number;
}

export interface Upcoming {
  days: number;
  /** Total balance now (active regular accounts). */
  startMinor: number;
  items: UpcomingItem[];
  inMinor: number;
  outMinor: number;
  /** Lowest expected Total balance in the range (after the item that causes it), or null when nothing is due. */
  lowest: { minor: number; date: string } | null;
}

type Draft = Omit<UpcomingItem, "balanceAfterMinor">;

/** Each installment still (partly) unpaid that is due by `until`, with what is left of it. */
function installmentsDue(plan: PlanView, paidMinor: number, until: string) {
  return plan.schedule
    .filter((item) => item.cumulativeMinor > paidMinor && item.dueDate <= until)
    .map((item) => ({
      index: item.index,
      dueDate: item.dueDate,
      leftMinor: Math.min(item.amountMinor, item.cumulativeMinor - paidMinor),
    }));
}

export function getUpcoming(days: number, now: Date = new Date()): Upcoming {
  const today = todayLocalDate(now);
  const end = parseLocalDate(today);
  end.setDate(end.getDate() + days);
  const until = toLocalDate(end);
  end.setHours(23, 59, 59, 999);
  const drafts: Draft[] = [];

  for (const occurrence of listUpcomingOccurrences(end.getTime(), now.getTime())) {
    const amount = occurrence.amountMinor ?? 0;
    const effectMinor =
      occurrence.type === "income"
        ? amount
        : occurrence.type === "expense"
          ? occurrence.fromCredit
            ? 0
            : -amount
          : occurrence.fromCredit && !occurrence.toCredit
            ? amount
            : 0;
    drafts.push({
      key: `recurrence:${occurrence.recurrenceId}:${occurrence.at}`,
      kind: "recurrence",
      id: occurrence.recurrenceId,
      date: toLocalDate(new Date(occurrence.at)),
      overdue: false,
      title: occurrence.title,
      subtitle: [
        occurrence.subtitle,
        occurrence.fromCredit && occurrence.type !== "income" ? "adds a credit" : null,
        occurrence.blocked ? "paused" : null,
      ]
        .filter(Boolean)
        .join(" · "),
      icon: occurrence.icon,
      color: occurrence.color,
      amountMinor: occurrence.amountMinor,
      approximate: occurrence.approximate,
      effectMinor: occurrence.blocked ? 0 : effectMinor,
      tone: occurrence.type === "transfer" ? "neutral" : occurrence.type,
    });
  }

  for (const debt of getDebtsList().active) {
    if (debt.settled) continue;
    const borrowed = debt.direction === "borrowed";
    const sign = borrowed ? -1 : 1;
    const base = {
      kind: "debt" as const,
      id: debt.id,
      icon: debt.icon,
      color: "",
      approximate: false,
      tone: borrowed ? ("expense" as const) : ("income" as const),
    };
    if (debt.plan) {
      for (const due of installmentsDue(debt.plan, debt.paidMinor, until)) {
        drafts.push({
          ...base,
          key: `debt:${debt.id}:${due.index}`,
          date: due.dueDate,
          overdue: due.dueDate < today,
          title: `${borrowed ? "Pay" : "Collect from"} ${debt.name}`,
          subtitle: `Installment ${due.index + 1} of ${debt.plan.count}`,
          amountMinor: due.leftMinor,
          effectMinor: sign * due.leftMinor,
        });
      }
    } else if (debt.dueDate && debt.dueDate <= until) {
      drafts.push({
        ...base,
        key: `debt:${debt.id}`,
        date: debt.dueDate,
        overdue: debt.dueDate < today,
        title: `${borrowed ? "Pay back" : "Collect from"} ${debt.name}`,
        subtitle: borrowed ? "Debt deadline" : "Lending deadline",
        amountMinor: debt.outstandingMinor,
        effectMinor: sign * debt.outstandingMinor,
      });
    }
  }

  for (const credit of getCreditsList().active) {
    if (credit.settled) continue;
    const base = {
      kind: "credit" as const,
      id: credit.id,
      icon: credit.icon,
      color: "",
      approximate: false,
      tone: "expense" as const,
    };
    if (credit.plan) {
      for (const due of installmentsDue(credit.plan, credit.paidMinor, until)) {
        drafts.push({
          ...base,
          key: `credit:${credit.id}:${due.index}`,
          date: due.dueDate,
          overdue: due.dueDate < today,
          title: `Pay ${credit.name}`,
          subtitle: `${credit.accountName ?? "Credit"} · installment ${due.index + 1} of ${credit.plan.count}`,
          amountMinor: due.leftMinor,
          effectMinor: -due.leftMinor,
        });
      }
    } else if (credit.dueDate && credit.dueDate <= until) {
      drafts.push({
        ...base,
        key: `credit:${credit.id}`,
        date: credit.dueDate,
        overdue: credit.dueDate < today,
        title: `Pay ${credit.name}`,
        subtitle: credit.accountName ?? "Credit",
        amountMinor: credit.outstandingMinor,
        effectMinor: -credit.outstandingMinor,
      });
    }
  }

  // Overdue first (they are due now), then by date; money going out before money coming in on the same day.
  drafts.sort(
    (a, b) =>
      Number(b.overdue) - Number(a.overdue) ||
      a.date.localeCompare(b.date) ||
      a.effectMinor - b.effectMinor ||
      a.title.localeCompare(b.title),
  );

  const startMinor = getAccountsList().active.reduce((sum, account) => sum + account.balanceMinor, 0);
  let balance = startMinor;
  let lowest: Upcoming["lowest"] = null;
  let inMinor = 0;
  let outMinor = 0;
  const items = drafts.map((draft) => {
    balance += draft.effectMinor;
    if (draft.effectMinor > 0) inMinor += draft.effectMinor;
    if (draft.effectMinor < 0) outMinor -= draft.effectMinor;
    if (lowest === null || balance < lowest.minor) lowest = { minor: balance, date: draft.overdue ? today : draft.date };
    return { ...draft, balanceAfterMinor: balance };
  });
  return { days, startMinor, items, inMinor, outMinor, lowest };
}
