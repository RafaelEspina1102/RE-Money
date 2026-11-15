CREATE TABLE `accounts` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`name` text NOT NULL,
	`icon` text DEFAULT 'wallet' NOT NULL,
	`color` text DEFAULT '#1E88E5' NOT NULL,
	`opening_balance_minor` integer DEFAULT 0 NOT NULL,
	`opened_on` text NOT NULL,
	`sort_order` integer DEFAULT 0 NOT NULL,
	`archived_at` integer,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `accounts_active_name_unique` ON `accounts` (lower(name)) WHERE archived_at IS NULL;--> statement-breakpoint
CREATE INDEX `accounts_archived_sort_idx` ON `accounts` (archived_at,sort_order);--> statement-breakpoint
CREATE TABLE `budgets` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`category_id` integer NOT NULL,
	`period` text NOT NULL,
	`limit_minor` integer NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	FOREIGN KEY (`category_id`) REFERENCES `categories`(`id`) ON UPDATE no action ON DELETE restrict,
	CONSTRAINT "budgets_limit_non_negative" CHECK(limit_minor >= 0)
);
--> statement-breakpoint
CREATE UNIQUE INDEX `budgets_category_period_unique` ON `budgets` (category_id,period);--> statement-breakpoint
CREATE INDEX `budgets_period_idx` ON `budgets` (period);--> statement-breakpoint
CREATE TABLE `categories` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`name` text NOT NULL,
	`kind` text NOT NULL,
	`icon` text DEFAULT 'tag' NOT NULL,
	`color` text DEFAULT '#607D8B' NOT NULL,
	`parent_id` integer,
	`show_in_reports` integer DEFAULT true NOT NULL,
	`sort_order` integer DEFAULT 0 NOT NULL,
	`archived_at` integer,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	FOREIGN KEY (`parent_id`) REFERENCES `categories`(`id`) ON UPDATE no action ON DELETE restrict,
	CONSTRAINT "categories_kind_check" CHECK(kind IN ('income', 'expense')),
	CONSTRAINT "categories_not_own_parent" CHECK(parent_id IS NULL OR parent_id <> id)
);
--> statement-breakpoint
CREATE UNIQUE INDEX `categories_active_name_unique` ON `categories` (kind,lower(name)) WHERE archived_at IS NULL;--> statement-breakpoint
CREATE INDEX `categories_kind_archived_sort_idx` ON `categories` (kind,archived_at,sort_order);--> statement-breakpoint
CREATE INDEX `categories_parent_idx` ON `categories` (parent_id);--> statement-breakpoint
CREATE TABLE `credits` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`name` text NOT NULL,
	`icon` text DEFAULT 'credit-card' NOT NULL,
	`initial_owed_minor` integer NOT NULL,
	`due_date` text,
	`note` text,
	`archived_at` integer,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	CONSTRAINT "credits_owed_positive" CHECK(initial_owed_minor > 0)
);
--> statement-breakpoint
CREATE INDEX `credits_archived_idx` ON `credits` (archived_at);--> statement-breakpoint
CREATE TABLE `debts` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`direction` text NOT NULL,
	`name` text NOT NULL,
	`icon` text DEFAULT 'handshake' NOT NULL,
	`principal_minor` integer NOT NULL,
	`start_date` text NOT NULL,
	`due_date` text,
	`account_id` integer,
	`note` text,
	`archived_at` integer,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	FOREIGN KEY (`account_id`) REFERENCES `accounts`(`id`) ON UPDATE no action ON DELETE set null,
	CONSTRAINT "debts_direction_check" CHECK(direction IN ('borrowed', 'lent')),
	CONSTRAINT "debts_principal_positive" CHECK(principal_minor > 0)
);
--> statement-breakpoint
CREATE INDEX `debts_direction_archived_idx` ON `debts` (direction,archived_at);--> statement-breakpoint
CREATE INDEX `debts_account_idx` ON `debts` (account_id);--> statement-breakpoint
CREATE TABLE `savings_goals` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`name` text NOT NULL,
	`icon` text DEFAULT 'piggy-bank' NOT NULL,
	`target_minor` integer NOT NULL,
	`account_id` integer,
	`start_date` text NOT NULL,
	`due_date` text,
	`completed_at` integer,
	`note` text,
	`archived_at` integer,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	FOREIGN KEY (`account_id`) REFERENCES `accounts`(`id`) ON UPDATE no action ON DELETE set null,
	CONSTRAINT "savings_target_positive" CHECK(target_minor > 0)
);
--> statement-breakpoint
CREATE INDEX `savings_archived_idx` ON `savings_goals` (archived_at);--> statement-breakpoint
CREATE TABLE `transaction_entries` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`transaction_id` integer NOT NULL,
	`account_id` integer NOT NULL,
	`amount_minor` integer NOT NULL,
	`created_at` integer NOT NULL,
	FOREIGN KEY (`transaction_id`) REFERENCES `transactions`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`account_id`) REFERENCES `accounts`(`id`) ON UPDATE no action ON DELETE restrict,
	CONSTRAINT "entries_amount_non_zero" CHECK(amount_minor <> 0)
);
--> statement-breakpoint
CREATE INDEX `entries_transaction_idx` ON `transaction_entries` (transaction_id);--> statement-breakpoint
CREATE INDEX `entries_account_idx` ON `transaction_entries` (account_id,created_at);--> statement-breakpoint
CREATE TABLE `transactions` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`type` text NOT NULL,
	`amount_minor` integer NOT NULL,
	`occurred_at` integer NOT NULL,
	`local_date` text NOT NULL,
	`period` text NOT NULL,
	`category_id` integer,
	`debt_id` integer,
	`credit_id` integer,
	`savings_goal_id` integer,
	`note` text,
	`idempotency_key` text,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	FOREIGN KEY (`category_id`) REFERENCES `categories`(`id`) ON UPDATE no action ON DELETE restrict,
	FOREIGN KEY (`debt_id`) REFERENCES `debts`(`id`) ON UPDATE no action ON DELETE restrict,
	FOREIGN KEY (`credit_id`) REFERENCES `credits`(`id`) ON UPDATE no action ON DELETE restrict,
	FOREIGN KEY (`savings_goal_id`) REFERENCES `savings_goals`(`id`) ON UPDATE no action ON DELETE restrict,
	CONSTRAINT "transactions_type_check" CHECK(type IN ('income','expense','transfer','debt_borrow','debt_lend','debt_repay','debt_collect','credit_payment','savings_deposit','savings_withdraw')),
	CONSTRAINT "transactions_amount_positive" CHECK(amount_minor > 0),
	CONSTRAINT "transactions_period_matches_date" CHECK(period = substr(local_date, 1, 7)),
	CONSTRAINT "transactions_category_link" CHECK((type IN ('income','expense')) = (category_id IS NOT NULL)),
	CONSTRAINT "transactions_debt_link" CHECK((type IN ('debt_borrow','debt_lend','debt_repay','debt_collect')) = (debt_id IS NOT NULL)),
	CONSTRAINT "transactions_credit_link" CHECK((type = 'credit_payment') = (credit_id IS NOT NULL)),
	CONSTRAINT "transactions_savings_link" CHECK((type IN ('savings_deposit','savings_withdraw')) = (savings_goal_id IS NOT NULL))
);
--> statement-breakpoint
CREATE UNIQUE INDEX `transactions_idempotency_unique` ON `transactions` (idempotency_key) WHERE idempotency_key IS NOT NULL;--> statement-breakpoint
CREATE INDEX `transactions_period_occurred_idx` ON `transactions` (period,occurred_at);--> statement-breakpoint
CREATE INDEX `transactions_type_period_idx` ON `transactions` (type,period);--> statement-breakpoint
CREATE INDEX `transactions_category_period_idx` ON `transactions` (category_id,period);--> statement-breakpoint
CREATE INDEX `transactions_debt_idx` ON `transactions` (debt_id);--> statement-breakpoint
CREATE INDEX `transactions_credit_idx` ON `transactions` (credit_id);--> statement-breakpoint
CREATE INDEX `transactions_savings_idx` ON `transactions` (savings_goal_id);--> statement-breakpoint
CREATE INDEX `transactions_occurred_idx` ON `transactions` (occurred_at);