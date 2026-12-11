import {
  ArrowLeftRight,
  Bell,
  CalendarClock,
  CalendarRange,
  ChartPie,
  Coins,
  CreditCard,
  Database,
  FileSpreadsheet,
  Flag,
  HandCoins,
  Handshake,
  Info,
  Landmark,
  List,
  ListFilter,
  type LucideIcon,
  Menu,
  PiggyBank,
  Plus,
  Receipt,
  Repeat,
  RotateCcw,
  ShieldCheck,
  Sparkles,
  Tags,
  Target,
  Trash2,
  Undo2,
  Wallet,
} from "lucide-react-native";

/**
 * Everything the tutorial says. Plain data: the examples never touch the database.
 *
 * Keep it true: when a feature's behaviour changes, change its page here in the same
 * task (AGENTS.md). Amounts are whole units of the user's currency; in text write
 * them as `{1000}` so they are shown in that currency.
 */

export interface SampleAccount {
  name: string;
  icon: string;
  color: string;
  /** Shows "available" credit instead of a balance. */
  credit?: boolean;
}

/** Totals the examples talk about, with the name used on screen. */
export const METRICS = {
  totalBalance: "Total balance",
  expense: "Expense",
  income: "Income",
  toPay: "Debt to pay",
  toReceive: "Debt to receive",
  creditToPay: "Credit to pay",
  saved: "Saved in the goal",
} as const;
export type Metric = keyof typeof METRICS;

export type EffectTone = "income" | "expense" | "neutral" | "plain";

/** One line of "what happens" under an example. */
export type Effect =
  | { kind: "balance"; account: SampleAccount; before: number; after: number }
  /** A row added to Records. `unsigned`: Records shows it without + or − (transfers, credit payments). */
  | { kind: "record"; title: string; detail: string; amount: number; tone: EffectTone; unsigned?: true }
  | { kind: "noRecord" }
  /** The total after the action. */
  | { kind: "total"; metric: Metric; amount: number }
  | { kind: "same"; metric: Metric }
  | { kind: "value"; label: string; amount: number; tone?: EffectTone }
  | { kind: "text"; label: string; text: string };

export interface ExampleOption {
  id: string;
  label: string;
  effects: Effect[];
  note?: string;
}

export interface TutorialExample {
  id: string;
  /** The situation, e.g. "You have {5000} in Cash and borrow {1000} from Juan." */
  situation: string;
  /** With one option, no switch is shown. */
  options: ExampleOption[];
}

export interface TutorialPage {
  title: string;
  Icon: LucideIcon;
  text: string;
  example?: TutorialExample;
  /** Where things are: icon, name, what it's for. */
  places?: { Icon: LucideIcon; name: string; text: string }[];
  points?: string[];
}

export const TOPIC_IDS = [
  "debts",
  "credit",
  "savings",
  "budget",
  "analysis",
  "recurrences",
  "reminders",
  "records",
  "backup",
] as const;
export type TopicId = (typeof TOPIC_IDS)[number];

export interface TutorialTopic {
  id: TopicId;
  title: string;
  summary: string;
  Icon: LucideIcon;
  pages: TutorialPage[];
}

const CASH: SampleAccount = { name: "Cash", icon: "wallet", color: "#43A047" };
const BANK: SampleAccount = { name: "Bank", icon: "landmark", color: "#1E88E5" };
const CARD: SampleAccount = { name: "Card", icon: "credit-card", color: "#8E24AA", credit: true };
const COINS: SampleAccount = { name: "Coins", icon: "coins", color: "#F9A825" };

/** Shown on first open, before the topic list. */
export const BASICS: TutorialPage[] = [
  {
    title: "Welcome to RE-Money",
    Icon: Sparkles,
    text: "A budget app that works without internet. Your records are stored only on this phone, and there is no account to sign up for.",
    points: [
      "These few pages show the basics. You can skip them at any time.",
      "In the examples, tap the choices to see what each one does. They are only examples: nothing is added to your records.",
    ],
  },
  {
    title: "Accounts: where your money is",
    Icon: Wallet,
    text: "Add an account for each place you keep money, such as Cash, a bank or an e-wallet. The initial amount is what is in it today.",
    example: {
      id: "initial-amount",
      situation: "You add a Cash account.",
      options: [
        {
          id: "with",
          label: "Start with {5000}",
          effects: [
            { kind: "total", metric: "totalBalance", amount: 5000 },
            { kind: "same", metric: "income" },
            { kind: "noRecord" },
          ],
          note: "The initial amount is money you already had, so it isn't counted as income.",
        },
        {
          id: "zero",
          label: "Start at {0}",
          effects: [
            { kind: "total", metric: "totalBalance", amount: 0 },
            { kind: "same", metric: "income" },
            { kind: "noRecord" },
          ],
          note: "The balance stays at zero until you add an income or move money into the account.",
        },
      ],
    },
    points: [
      "At the bottom of the Accounts tab, Net worth shows your accounts and savings, plus money owed to you, minus your debts and credits to pay. Tap Show breakdown to see each part.",
    ],
  },
  {
    title: "Adding records",
    Icon: Plus,
    text: "Tap the round + button at the bottom to record money coming in, going out, or moving between your own accounts.",
    example: {
      id: "entry-type",
      situation: "You have {5000} in Cash and {2000} in Bank, and record {1000}.",
      options: [
        {
          id: "income",
          label: "Income",
          effects: [
            { kind: "balance", account: CASH, before: 5000, after: 6000 },
            { kind: "record", title: "Salary", detail: "Cash", amount: 1000, tone: "income" },
            { kind: "total", metric: "income", amount: 1000 },
          ],
          note: "Money you received, such as salary.",
        },
        {
          id: "expense",
          label: "Expense",
          effects: [
            { kind: "balance", account: CASH, before: 5000, after: 4000 },
            { kind: "record", title: "Food", detail: "Cash", amount: -1000, tone: "expense" },
            { kind: "total", metric: "expense", amount: 1000 },
          ],
          note: "Money you spent, such as food or bills.",
        },
        {
          id: "transfer",
          label: "Transfer",
          effects: [
            { kind: "balance", account: CASH, before: 5000, after: 4000 },
            { kind: "balance", account: BANK, before: 2000, after: 3000 },
            { kind: "record", title: "Transfer", detail: "Cash → Bank", amount: 1000, tone: "neutral", unsigned: true },
            { kind: "same", metric: "totalBalance" },
            { kind: "same", metric: "income" },
            { kind: "same", metric: "expense" },
          ],
          note: "Your own money changing place. It is not an income or an expense.",
        },
      ],
    },
    points: [
      "Paid with two accounts, like Cash and Coins? Type the total, tap + Add another account and type that account's part. The first account pays the rest, all in one record.",
      "You can also add an expense from your phone's home screen: add the RE-Money Balance widget (Settings → Home-screen widget) and tap + Expense. The widget shows your Total balance or the accounts you choose, and can hide the amounts until you tap Show.",
    ],
  },
  {
    title: "Categories: what it was for",
    Icon: Tags,
    text: "Every income and expense needs a category, such as Salary, Food or Transport. You create your own in the Categories tab.",
    points: [
      "A category can have subcategories, for example Food with Groceries and Eating out. Analysis and Budget add them to the main category.",
      "Transfers, debts and savings don't need a category.",
    ],
  },
  {
    title: "Finding your way",
    Icon: Menu,
    text: "The tabs are at the bottom. The rest is in the ☰ menu at the top left.",
    places: [
      { Icon: List, name: "Records", text: "Everything you recorded, month by month" },
      { Icon: ChartPie, name: "Analysis", text: "Where your money goes" },
      { Icon: Target, name: "Budget", text: "Monthly limits for your spending" },
      { Icon: Wallet, name: "Accounts", text: "Your accounts and their balances" },
      { Icon: Tags, name: "Categories", text: "Your income and expense categories" },
      { Icon: Menu, name: "☰ menu", text: "Debt, Upcoming, Recurrences, Savings, Recently deleted, Settings" },
      { Icon: Bell, name: "Bell", text: "Deadlines that are coming up" },
    ],
  },
];

export const TOPICS: TutorialTopic[] = [
  {
    id: "debts",
    title: "Borrowing and lending",
    summary: "With or without an account, paying back, paying extra",
    Icon: HandCoins,
    pages: [
      {
        title: "Borrowing money",
        Icon: HandCoins,
        text: "Open ☰ → Debt → Add debt and choose Borrowing. Choosing an account is optional, and it changes what happens.",
        example: {
          id: "borrow",
          situation: "You have {5000} in Cash and borrow {1000} from Juan.",
          options: [
            {
              id: "with",
              label: "With account",
              effects: [
                { kind: "balance", account: CASH, before: 5000, after: 6000 },
                { kind: "record", title: "Borrowed · Juan", detail: "Cash", amount: 1000, tone: "neutral" },
                { kind: "total", metric: "toPay", amount: 1000 },
                { kind: "same", metric: "income" },
              ],
              note: "Choose this when the borrowed money went into that account. It isn't income, because you have to pay it back.",
            },
            {
              id: "without",
              label: "No account",
              effects: [
                { kind: "balance", account: CASH, before: 5000, after: 5000 },
                { kind: "noRecord" },
                { kind: "total", metric: "toPay", amount: 1000 },
                { kind: "same", metric: "income" },
              ],
              note: "Only the debt is tracked. Choose this when no money went into your accounts now, for example an old debt from before you used this app.",
            },
          ],
        },
      },
      {
        title: "Lending money",
        Icon: Handshake,
        text: "Choose Lending when someone owes you. It works the same way, in the other direction.",
        example: {
          id: "lend",
          situation: "You have {5000} in Cash and lend {1000} to Ana.",
          options: [
            {
              id: "with",
              label: "With account",
              effects: [
                { kind: "balance", account: CASH, before: 5000, after: 4000 },
                { kind: "record", title: "Lent · Ana", detail: "Cash", amount: -1000, tone: "neutral" },
                { kind: "total", metric: "toReceive", amount: 1000 },
                { kind: "same", metric: "expense" },
              ],
              note: "Choose this when the money came out of that account. It isn't an expense, because you will get it back.",
            },
            {
              id: "without",
              label: "No account",
              effects: [
                { kind: "balance", account: CASH, before: 5000, after: 5000 },
                { kind: "noRecord" },
                { kind: "total", metric: "toReceive", amount: 1000 },
                { kind: "same", metric: "expense" },
              ],
              note: "Only what Ana owes you is tracked. Choose this for money you lent before you used this app.",
            },
          ],
        },
      },
      {
        title: "Paying back",
        Icon: Undo2,
        text: "Tap Pay on the debt (or Collect, if you lent). A payment always uses an account, even if the debt was added without one.",
        example: {
          id: "repay",
          situation: "You have {5000} in Cash and owe Juan {1000}.",
          options: [
            {
              id: "part",
              label: "Pay {400}",
              effects: [
                { kind: "balance", account: CASH, before: 5000, after: 4600 },
                { kind: "record", title: "Debt repayment · Juan", detail: "Cash", amount: -400, tone: "neutral" },
                { kind: "total", metric: "toPay", amount: 600 },
                { kind: "same", metric: "expense" },
              ],
              note: "You can pay in parts. The debt shows how much is left.",
            },
            {
              id: "exact",
              label: "Pay {1000}",
              effects: [
                { kind: "balance", account: CASH, before: 5000, after: 4000 },
                { kind: "record", title: "Debt repayment · Juan", detail: "Cash", amount: -1000, tone: "neutral" },
                { kind: "total", metric: "toPay", amount: 0 },
                { kind: "same", metric: "expense" },
              ],
              note: "The debt is settled and moves to the Completed section at the bottom of the list. Paying back isn't an expense.",
            },
            {
              id: "more",
              label: "Pay {1200}",
              effects: [
                { kind: "balance", account: CASH, before: 5000, after: 3800 },
                { kind: "record", title: "Debt repayment · Juan", detail: "Cash", amount: -1000, tone: "neutral" },
                { kind: "record", title: "Debt interest", detail: "Cash · Extra on Juan", amount: -200, tone: "expense" },
                { kind: "total", metric: "toPay", amount: 0 },
                { kind: "total", metric: "expense", amount: 200 },
              ],
              note: "Only the extra {200} counts as an expense. If you lent and receive more than you lent, the extra counts as income (Lending interest).",
            },
          ],
        },
      },
      {
        title: "When someone pays for you",
        Icon: Receipt,
        text: "Paying back a debt isn't an expense. So if you want the thing itself to count as an expense, add it too.",
        example: {
          id: "paid-for-you",
          situation: "You have {5000} in Cash. Juan pays a shop {1000} for your shoes.",
          options: [
            {
              id: "debt-only",
              label: "Debt only",
              effects: [
                { kind: "balance", account: CASH, before: 5000, after: 5000 },
                { kind: "noRecord" },
                { kind: "total", metric: "toPay", amount: 1000 },
                { kind: "same", metric: "expense" },
              ],
              note: "You add the debt with no account. You can see that you owe Juan, but the shoes never appear in your spending.",
            },
            {
              id: "debt-and-expense",
              label: "Debt + expense",
              effects: [
                { kind: "balance", account: CASH, before: 5000, after: 5000 },
                { kind: "record", title: "Borrowed · Juan", detail: "Cash", amount: 1000, tone: "neutral" },
                { kind: "record", title: "Shopping", detail: "Cash", amount: -1000, tone: "expense" },
                { kind: "total", metric: "toPay", amount: 1000 },
                { kind: "total", metric: "expense", amount: 1000 },
              ],
              note: "You add the debt with Cash, then an expense of {1000} from Cash. Cash ends up the same, and the shoes count as spending.",
            },
          ],
        },
      },
      {
        title: "Good to know about debts",
        Icon: Info,
        text: "Tap a debt to see its payments, edit it, archive it or delete it.",
        points: [
          "The account and Borrowing/Lending can't be changed after saving. To change them, delete the debt and add it again.",
          "Debt records in Records are opened and changed from the debt, so the two always match.",
          "Deleting a debt also deletes its records and puts the account balances back. Archiving only hides it from the list.",
          "Add a deadline to be reminded before it's due.",
          "Paying back monthly? Turn on Pay in installments in the debt form. Each installment gets its own due date and reminder. If the total to pay is more than you borrowed, the difference is counted as Debt interest, a share with each payment.",
        ],
      },
    ],
  },
  {
    id: "credit",
    title: "Credit cards",
    summary: "Credit accounts, buying with a card, installments, paying the bill",
    Icon: CreditCard,
    pages: [
      {
        title: "Buying with a card",
        Icon: CreditCard,
        text: "Add your card in Accounts → Add credit account, with its credit limit. Its balance is the credit you have left. It is not your money, so it isn't part of Total balance.",
        example: {
          id: "buy",
          situation: "You have {5000} in Cash and a card with a {10000} limit. You buy shoes for {1000}.",
          options: [
            {
              id: "cash",
              label: "With Cash",
              effects: [
                { kind: "balance", account: CASH, before: 5000, after: 4000 },
                { kind: "record", title: "Shopping", detail: "Cash", amount: -1000, tone: "expense" },
                { kind: "total", metric: "expense", amount: 1000 },
                { kind: "total", metric: "totalBalance", amount: 4000 },
                { kind: "same", metric: "creditToPay" },
              ],
            },
            {
              id: "card",
              label: "With the card",
              effects: [
                { kind: "balance", account: CARD, before: 10000, after: 9000 },
                { kind: "record", title: "Shopping", detail: "Card", amount: -1000, tone: "expense" },
                { kind: "total", metric: "expense", amount: 1000 },
                { kind: "same", metric: "totalBalance" },
                { kind: "total", metric: "creditToPay", amount: 1000 },
              ],
              note: "It counts as an expense on the day you buy. A credit named after the category is added in ☰ → Debt → Credit, due in one month.",
            },
          ],
        },
      },
      {
        title: "Paying the card",
        Icon: Undo2,
        text: "Open ☰ → Debt → Credit and tap Pay. You can't pay more than what's left.",
        example: {
          id: "pay",
          situation: "You have {5000} in Cash and owe {1000} on the card for Shopping.",
          options: [
            {
              id: "all",
              label: "Pay {1000}",
              effects: [
                { kind: "balance", account: CASH, before: 5000, after: 4000 },
                { kind: "balance", account: CARD, before: 9000, after: 10000 },
                { kind: "record", title: "Credit payment · Shopping", detail: "Cash", amount: 1000, tone: "neutral", unsigned: true },
                { kind: "total", metric: "creditToPay", amount: 0 },
                { kind: "same", metric: "expense" },
              ],
              note: "The card gets its credit back. It isn't a second expense: the shoes were already counted when you bought them.",
            },
            {
              id: "part",
              label: "Pay {400}",
              effects: [
                { kind: "balance", account: CASH, before: 5000, after: 4600 },
                { kind: "balance", account: CARD, before: 9000, after: 9400 },
                { kind: "record", title: "Credit payment · Shopping", detail: "Cash", amount: 400, tone: "neutral", unsigned: true },
                { kind: "total", metric: "creditToPay", amount: 600 },
                { kind: "same", metric: "expense" },
              ],
              note: "You can pay in parts until nothing is left.",
            },
          ],
        },
      },
      {
        title: "Paying in installments",
        Icon: CalendarRange,
        text: "When you buy with a card, turn on Pay in installments on the + screen. Enter the number of months and the first due date. If the bank adds interest, enter the Total to pay too.",
        example: {
          id: "installments",
          situation: "You buy a phone for {12000} with a card that has a {20000} limit, in 12 monthly installments.",
          options: [
            {
              id: "zero",
              label: "0%",
              effects: [
                { kind: "balance", account: CARD, before: 20000, after: 8000 },
                { kind: "record", title: "Shopping", detail: "Card", amount: -12000, tone: "expense" },
                { kind: "total", metric: "expense", amount: 12000 },
                { kind: "total", metric: "creditToPay", amount: 12000 },
                { kind: "value", label: "Each installment", amount: 1000 },
              ],
              note: "The phone counts as an expense on the day you buy it. Each month the credit is due again for the next installment, and Pay is filled in with it.",
            },
            {
              id: "interest",
              label: "Total to pay {12600}",
              effects: [
                { kind: "balance", account: CARD, before: 20000, after: 8000 },
                { kind: "record", title: "Shopping", detail: "Card", amount: -12000, tone: "expense" },
                { kind: "total", metric: "expense", amount: 12000 },
                { kind: "total", metric: "creditToPay", amount: 12600 },
                { kind: "value", label: "Each installment", amount: 1050 },
                { kind: "value", label: "Interest in each payment", amount: 50, tone: "expense" },
              ],
              note: "The {600} extra is interest. It is counted as Debt interest, {50} with each payment, in the month you pay it. The card gets back {12000} in all.",
            },
          ],
        },
        points: ["You can add or change a plan later: open the credit in ☰ → Debt → Credit and tap Edit."],
      },
      {
        title: "Taking cash from the card",
        Icon: ArrowLeftRight,
        text: "For a cash advance, add a Transfer from the card to one of your accounts.",
        example: {
          id: "card-transfer",
          situation: "You have {5000} in Cash and transfer {1000} from the card to Cash.",
          options: [
            {
              id: "transfer",
              label: "Transfer",
              effects: [
                { kind: "balance", account: CARD, before: 10000, after: 9000 },
                { kind: "balance", account: CASH, before: 5000, after: 6000 },
                { kind: "record", title: "Transfer", detail: "Card → Cash", amount: 1000, tone: "neutral", unsigned: true },
                { kind: "total", metric: "creditToPay", amount: 1000 },
                { kind: "same", metric: "income" },
                { kind: "same", metric: "expense" },
              ],
              note: "The credit is named \"Transfer to Cash\". It only becomes an expense when you spend the cash.",
            },
          ],
        },
        points: [
          "A credit account can't receive income or transfers, and can't be used for debts, savings or paying other credits.",
          "To change or delete a purchase made with the card, open its credit.",
        ],
      },
      {
        title: "Secured card",
        Icon: Landmark,
        text: "If the bank asked for a security deposit, turn on Secured card when you add the credit account (or later in its edit form). Enter the deposit, the account you paid it from, and the credit limit the bank gave you.",
        example: {
          id: "secured",
          situation: "You have {5000} in Cash. You pay a {2000} deposit and the bank gives you a card with a {3000} limit.",
          options: [
            {
              id: "deposit",
              label: "Add the card",
              effects: [
                { kind: "balance", account: CASH, before: 5000, after: 3000 },
                { kind: "record", title: "Lent · Security deposit · Card", detail: "Cash", amount: -2000, tone: "neutral" },
                { kind: "total", metric: "toReceive", amount: 2000 },
                { kind: "same", metric: "expense" },
              ],
              note: "The deposit is kept in ☰ → Debt as money the bank owes you, not as an expense. When the bank gives it back, open it there and tap Collect.",
            },
          ],
        },
      },
    ],
  },
  {
    id: "savings",
    title: "Savings goals",
    summary: "Starting a goal, deposits and withdrawals",
    Icon: PiggyBank,
    pages: [
      {
        title: "Starting a goal",
        Icon: PiggyBank,
        text: "Open ☰ → Savings → Add savings goal. The initial amount is optional.",
        example: {
          id: "new-goal",
          situation: "You have {5000} in Cash and start a {10000} goal named Trip.",
          options: [
            {
              id: "initial",
              label: "Put in {1000}",
              effects: [
                { kind: "balance", account: CASH, before: 5000, after: 4000 },
                { kind: "record", title: "Savings deposit · Trip", detail: "Cash", amount: -1000, tone: "neutral" },
                { kind: "total", metric: "saved", amount: 1000 },
                { kind: "same", metric: "expense" },
              ],
              note: "The initial amount is real money leaving an account, so you must choose which one.",
            },
            {
              id: "none",
              label: "Start at {0}",
              effects: [
                { kind: "balance", account: CASH, before: 5000, after: 5000 },
                { kind: "noRecord" },
                { kind: "total", metric: "saved", amount: 0 },
              ],
              note: "No money moves yet. If you choose an account, it is only selected for you the next time you deposit or withdraw.",
            },
          ],
        },
      },
      {
        title: "Deposit and withdraw",
        Icon: ArrowLeftRight,
        text: "Money in a goal is set apart from your accounts, so it isn't part of Total balance.",
        example: {
          id: "move",
          situation: "You have {5000} in Cash and {3000} saved for Trip.",
          options: [
            {
              id: "deposit",
              label: "Deposit {1000}",
              effects: [
                { kind: "balance", account: CASH, before: 5000, after: 4000 },
                { kind: "record", title: "Savings deposit · Trip", detail: "Cash", amount: -1000, tone: "neutral" },
                { kind: "total", metric: "saved", amount: 4000 },
                { kind: "total", metric: "totalBalance", amount: 4000 },
                { kind: "same", metric: "expense" },
              ],
              note: "Saving isn't an expense. It's still your money.",
            },
            {
              id: "withdraw",
              label: "Withdraw {1000}",
              effects: [
                { kind: "balance", account: CASH, before: 5000, after: 6000 },
                { kind: "record", title: "Savings withdrawal · Trip", detail: "Cash", amount: 1000, tone: "neutral" },
                { kind: "total", metric: "saved", amount: 2000 },
                { kind: "total", metric: "totalBalance", amount: 6000 },
                { kind: "same", metric: "income" },
              ],
              note: "Taking it back isn't income. You can't withdraw more than what is saved.",
            },
          ],
        },
      },
      {
        title: "Reaching a goal",
        Icon: Flag,
        text: "A goal moves to Completed when it reaches its target.",
        points: [
          "Withdraw everything gives all the money back to an account and closes the goal. You can reopen it later from its details.",
          "Add a target date to be reminded before it.",
          "Deleting a goal also deletes its deposits and withdrawals, and puts the account balances back.",
        ],
      },
    ],
  },
  {
    id: "budget",
    title: "Budget",
    summary: "Monthly limits and what counts toward them",
    Icon: Target,
    pages: [
      {
        title: "Setting a limit",
        Icon: Target,
        text: "In the Budget tab, tap an expense category and set how much you want to spend on it this month.",
        example: {
          id: "limit",
          situation: "You set a {5000} limit for Food.",
          options: [
            {
              id: "within",
              label: "Spend {3000}",
              effects: [
                { kind: "value", label: "Limit", amount: 5000 },
                { kind: "value", label: "Spent", amount: 3000 },
                { kind: "value", label: "Remaining", amount: 2000 },
              ],
            },
            {
              id: "over",
              label: "Spend {6000}",
              effects: [
                { kind: "value", label: "Limit", amount: 5000 },
                { kind: "value", label: "Spent", amount: 6000 },
                { kind: "value", label: "Over by", amount: 1000, tone: "expense" },
              ],
              note: "Going over only shows a warning color. The app never stops you from adding an expense.",
            },
          ],
        },
      },
      {
        title: "What counts in a budget",
        Icon: Info,
        text: "Each month has its own limits. Use Copy budget from another month to reuse them.",
        points: [
          "Counted: every expense in the category and its subcategories, including what you buy with a credit account.",
          "Not counted: transfers, savings, lending, and paying back debts or credits.",
        ],
      },
    ],
  },
  {
    id: "analysis",
    title: "Analysis",
    summary: "Expense, income, cash flow, comparing months",
    Icon: ChartPie,
    pages: [
      {
        title: "Ways to look at a month",
        Icon: ChartPie,
        text: "Choose what to see at the top of the Analysis tab. A 6-month trend is shown below it.",
        example: {
          id: "modes",
          situation: "This month you earned {20000}, spent {3000} on Food, paid back {1000} of a debt and saved {2000}.",
          options: [
            {
              id: "expense",
              label: "Expense",
              effects: [
                { kind: "value", label: "Food", amount: 3000, tone: "expense" },
                { kind: "value", label: "Total", amount: 3000, tone: "expense" },
              ],
              note: "Only real spending. Paying back the debt and saving aren't expenses.",
            },
            {
              id: "income",
              label: "Income",
              effects: [
                { kind: "value", label: "Salary", amount: 20000, tone: "income" },
                { kind: "value", label: "Total", amount: 20000, tone: "income" },
              ],
              note: "Only money you earned. Borrowed money isn't income.",
            },
            {
              id: "cashflow",
              label: "Cash flow",
              effects: [
                { kind: "value", label: "Money in", amount: 20000, tone: "income" },
                { kind: "value", label: "Money out", amount: 6000, tone: "expense" },
                { kind: "value", label: "Net cash movement", amount: 14000 },
              ],
              note: "All money that entered or left your accounts, including debts and savings.",
            },
          ],
        },
        points: [
          "Tap a category to see how it changed over the last 6 months.",
          "Compare months puts the month next to the previous month or the same month last year. Categories that changed the most come first.",
        ],
      },
    ],
  },
  {
    id: "recurrences",
    title: "Recurrences",
    summary: "Salary, rent and subscriptions added for you",
    Icon: Repeat,
    pages: [
      {
        title: "Records that repeat",
        Icon: Repeat,
        text: "Open ☰ → Recurrences to set up an income, expense or transfer that repeats every day, week, month or year.",
        example: {
          id: "edit",
          situation: "Your rent repeats every month, and this month's record was already added.",
          options: [
            {
              id: "recurrence",
              label: "Edit recurrence",
              effects: [
                { kind: "text", label: "Records already added", text: "Stay the same" },
                { kind: "text", label: "Next records", text: "Use the new details" },
              ],
              note: "Deleting the recurrence also keeps the records it already added.",
            },
            {
              id: "record",
              label: "Edit one record",
              effects: [
                { kind: "text", label: "That record", text: "Changes" },
                { kind: "text", label: "Next records", text: "Stay as planned" },
              ],
              note: "Use this when one month was different.",
            },
          ],
        },
        points: [
          "Records are added when you open the app. If you haven't opened it for a while, the missed ones are added too, with their own dates.",
          "Subscriptions in another currency, such as USD, are converted for you. This is the only thing the app uses the internet for, and you can turn it off in Settings → Exchange rates.",
        ],
      },
    ],
  },
  {
    id: "reminders",
    title: "Reminders",
    summary: "The bell and phone notifications",
    Icon: Bell,
    pages: [
      {
        title: "Never miss a deadline",
        Icon: Bell,
        text: "The bell at the top right lists debts, credits, savings goals and recurrences whose date is near. A red dot means there is something new.",
        points: [
          "Choose how many days before you want to be reminded in Settings → Reminders. You can also turn off each kind.",
          "The bell also reminds you to make a backup, 30 days after the last one. Change it in Settings → Reminders → Remind me to back up.",
          "Your phone can also notify you at 9:00 AM on the reminder day. Android asks for your permission first.",
          "Debts and credits that are almost due or overdue turn red in their list.",
        ],
      },
      {
        title: "What's coming up",
        Icon: CalendarClock,
        text: "Open ☰ → Upcoming to see everything due in the next 7, 30 or 90 days: recurrences, debts, credits and installments.",
        points: [
          "Each one shows what your Total balance should be after it, so you can see if money will run short. The lowest one is shown at the top.",
          "Spending with a card doesn't lower it until you pay the card.",
          "Tap one to open it.",
        ],
      },
    ],
  },
  {
    id: "records",
    title: "Records and mistakes",
    summary: "Search, select, shared payments, filter, undo, recently deleted, archive",
    Icon: List,
    pages: [
      {
        title: "Looking through records",
        Icon: ListFilter,
        text: "In Records, use the arrows to change the month and the filter bar to show only some accounts or categories.",
        points: [
          "With a filter, Expense and Income count only the records shown.",
          "Tap a record to see, edit or delete it. Records of debts, credits and savings are changed from where they belong.",
          "You can add a record with a future date. It shows in its month, but your account balance changes only on that day.",
          "Tap 🔍 next to the filter to search all months by note, category, account, amount or date.",
          "Touch and hold a record to select it, then tap others or Select all. You can delete them, or change their category, account or date, all at once. A deleted group comes back with one Undo.",
        ],
      },
      {
        title: "One purchase, several accounts",
        Icon: Coins,
        text: "When you pay one thing with money from two or more accounts, record it once. On the + screen, type the total and tap + Add another account.",
        example: {
          id: "shared-accounts",
          situation: "Lunch costs {135}. You pay {100} from Cash and {35} from Coins.",
          options: [
            {
              id: "one",
              label: "One record",
              effects: [
                { kind: "balance", account: CASH, before: 500, after: 400 },
                { kind: "balance", account: COINS, before: 50, after: 15 },
                { kind: "record", title: "Food", detail: "Cash + Coins", amount: -135, tone: "expense" },
                { kind: "total", metric: "expense", amount: 135 },
              ],
              note: "Type {135}, pick Food, tap + Add another account, choose Coins and type {35}. Cash pays the rest.",
            },
            {
              id: "two",
              label: "Two records",
              effects: [
                { kind: "balance", account: CASH, before: 500, after: 400 },
                { kind: "balance", account: COINS, before: 50, after: 15 },
                { kind: "record", title: "Food", detail: "Cash", amount: -100, tone: "expense" },
                { kind: "record", title: "Food", detail: "Coins", amount: -35, tone: "expense" },
                { kind: "total", metric: "expense", amount: 135 },
              ],
              note: "The same balances and totals, but two records to edit or delete.",
            },
          ],
        },
        points: [
          "The record has one category. Tap it to see how much each account paid.",
          "It works for income too, for example a salary split between two banks.",
          "Only regular accounts can share a record. A credit card pays alone.",
          "With an account filter, Expense and Income count only the part of the chosen accounts.",
          "Changing the account of several selected records at once isn't possible when a shared record is among them. Edit that one on its own.",
        ],
      },
      {
        title: "Undoing a delete",
        Icon: Trash2,
        text: "After you delete something, an Undo button shows for a few seconds. After that, you can still restore it for 2 days in ☰ → Recently deleted.",
        example: {
          id: "delete-account",
          situation: "You delete an account. What happens depends on whether it was used.",
          options: [
            {
              id: "unused",
              label: "Never used",
              effects: [
                { kind: "text", label: "The account", text: "Deleted" },
                { kind: "text", label: "Restore", text: "Within 2 days" },
              ],
            },
            {
              id: "used",
              label: "Has records",
              effects: [
                { kind: "text", label: "The account", text: "Archived, not deleted" },
                { kind: "text", label: "Total balance", text: "No longer includes it" },
                { kind: "text", label: "Records that only use it", text: "Hidden" },
                { kind: "text", label: "Restore", text: "Any time" },
              ],
              note: "Find it in Recently deleted → Archived. Debts, credits and savings keep the payments made with it.",
            },
          ],
        },
        points: ["A category that was used is archived too. Its records still show and count."],
      },
    ],
  },
  {
    id: "backup",
    title: "Backup and starting over",
    summary: "Keeping your data safe, resetting the app",
    Icon: Database,
    pages: [
      {
        title: "Keep a backup",
        Icon: ShieldCheck,
        text: "Your data is only on this phone. If you lose the phone or uninstall the app, it's gone unless you have a backup.",
        points: [
          "Export one in Settings → Backup and restore, and save the file somewhere else, such as your computer or cloud storage.",
          "To move to a new phone, install the app there and restore the file. Restoring replaces everything in the app.",
          "If you don't export one for 30 days, the bell reminds you.",
        ],
      },
      {
        title: "Records in a spreadsheet",
        Icon: FileSpreadsheet,
        text: "Settings → Backup and restore → Export records (CSV) makes a file you can open in Excel or Google Sheets. Choose a month, a year, all time or your own dates.",
        points: ["A CSV file is not a backup: it can't be restored into the app."],
      },
      {
        title: "Starting over",
        Icon: RotateCcw,
        text: "Settings → Start over has two choices. Export a backup first.",
        example: {
          id: "reset",
          situation: "You want a fresh start.",
          options: [
            {
              id: "records",
              label: "Records only",
              effects: [
                { kind: "text", label: "Kept", text: "Accounts at zero, categories, recurrences, settings" },
                { kind: "text", label: "Erased", text: "Records, budgets, debts, credits, savings" },
                { kind: "text", label: "Undo", text: "Within 2 days" },
              ],
              note: "Credit accounts keep their credit limit.",
            },
            {
              id: "everything",
              label: "Everything",
              effects: [
                { kind: "text", label: "Kept", text: "Nothing" },
                { kind: "text", label: "Erased", text: "All data and settings" },
                { kind: "text", label: "Undo", text: "Not possible" },
              ],
              note: "The app is like new, and this tutorial opens again.",
            },
          ],
        },
      },
    ],
  },
];

export function findTopic(id: string | undefined): TutorialTopic | undefined {
  return TOPICS.find((topic) => topic.id === id);
}
