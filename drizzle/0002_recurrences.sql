CREATE TABLE `recurrences` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`type` text NOT NULL,
	`amount_minor` integer NOT NULL,
	`account_id` integer NOT NULL,
	`to_account_id` integer,
	`category_id` integer,
	`note` text,
	`frequency` text NOT NULL,
	`interval_days` integer,
	`start_at` integer NOT NULL,
	`end_date` text,
	`last_occurrence_at` integer,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	FOREIGN KEY (`account_id`) REFERENCES `accounts`(`id`) ON UPDATE no action ON DELETE restrict,
	FOREIGN KEY (`to_account_id`) REFERENCES `accounts`(`id`) ON UPDATE no action ON DELETE restrict,
	FOREIGN KEY (`category_id`) REFERENCES `categories`(`id`) ON UPDATE no action ON DELETE restrict,
	CONSTRAINT "recurrences_type_check" CHECK(type IN ('income', 'expense', 'transfer')),
	CONSTRAINT "recurrences_amount_positive" CHECK(amount_minor > 0),
	CONSTRAINT "recurrences_frequency_check" CHECK(frequency IN ('days', 'monthly', 'yearly')),
	CONSTRAINT "recurrences_interval_check" CHECK((frequency = 'days') = (interval_days IS NOT NULL) AND (interval_days IS NULL OR interval_days >= 1)),
	CONSTRAINT "recurrences_category_link" CHECK((type IN ('income', 'expense')) = (category_id IS NOT NULL)),
	CONSTRAINT "recurrences_transfer_link" CHECK((type = 'transfer') = (to_account_id IS NOT NULL) AND (to_account_id IS NULL OR to_account_id <> account_id))
);
--> statement-breakpoint
CREATE INDEX `recurrences_type_idx` ON `recurrences` (type);--> statement-breakpoint
ALTER TABLE `transactions` ADD `recurrence_id` integer REFERENCES recurrences(id) ON DELETE SET NULL;--> statement-breakpoint
CREATE INDEX `transactions_recurrence_idx` ON `transactions` (recurrence_id);