-- Hand-written (do not regenerate). drizzle-kit's version (a) copied columns that
-- don't exist yet and (b) relied on PRAGMA foreign_keys=OFF, which is a no-op inside
-- the migration transaction, so DROP TABLE would SET NULL every
-- transactions.recurrence_id. This version keeps those links and converts rules:
--   days N  -> daily, every N
--   monthly -> monthly, every 1, on the start date's day
--   yearly  -> yearly, every 1, on the start date's month and day
-- Old monthly/yearly already clamped to the month's last day, so behaviour is unchanged.
CREATE TABLE `__recurrence_links` AS SELECT `id` AS `transaction_id`, `recurrence_id` FROM `transactions` WHERE `recurrence_id` IS NOT NULL;
--> statement-breakpoint
CREATE TABLE `__new_recurrences` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`type` text NOT NULL,
	`amount_minor` integer NOT NULL,
	`currency_code` text,
	`account_id` integer NOT NULL,
	`to_account_id` integer,
	`category_id` integer,
	`note` text,
	`frequency` text NOT NULL,
	`interval_count` integer DEFAULT 1 NOT NULL,
	`weekday` integer,
	`month_day` integer,
	`month` integer,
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
	CONSTRAINT "recurrences_frequency_check" CHECK(frequency IN ('daily', 'weekly', 'monthly', 'yearly')),
	CONSTRAINT "recurrences_interval_check" CHECK(interval_count >= 1),
	CONSTRAINT "recurrences_weekday_check" CHECK((frequency = 'weekly') = (weekday IS NOT NULL) AND (weekday IS NULL OR weekday BETWEEN 0 AND 6)),
	CONSTRAINT "recurrences_month_day_check" CHECK((frequency IN ('monthly', 'yearly')) = (month_day IS NOT NULL) AND (month_day IS NULL OR month_day = -1 OR month_day BETWEEN 1 AND 31)),
	CONSTRAINT "recurrences_month_check" CHECK((frequency = 'yearly') = (month IS NOT NULL) AND (month IS NULL OR month BETWEEN 1 AND 12)),
	CONSTRAINT "recurrences_category_link" CHECK((type IN ('income', 'expense')) = (category_id IS NOT NULL)),
	CONSTRAINT "recurrences_transfer_link" CHECK((type = 'transfer') = (to_account_id IS NOT NULL) AND (to_account_id IS NULL OR to_account_id <> account_id))
);
--> statement-breakpoint
INSERT INTO `__new_recurrences`("id", "type", "amount_minor", "currency_code", "account_id", "to_account_id", "category_id", "note", "frequency", "interval_count", "weekday", "month_day", "month", "start_at", "end_date", "last_occurrence_at", "created_at", "updated_at")
SELECT "id", "type", "amount_minor", "currency_code", "account_id", "to_account_id", "category_id", "note",
  CASE "frequency" WHEN 'days' THEN 'daily' ELSE "frequency" END,
  CASE "frequency" WHEN 'days' THEN "interval_days" ELSE 1 END,
  NULL,
  CASE WHEN "frequency" IN ('monthly', 'yearly') THEN CAST(strftime('%d', "start_at" / 1000, 'unixepoch', 'localtime') AS INTEGER) END,
  CASE WHEN "frequency" = 'yearly' THEN CAST(strftime('%m', "start_at" / 1000, 'unixepoch', 'localtime') AS INTEGER) END,
  "start_at", "end_date", "last_occurrence_at", "created_at", "updated_at"
FROM `recurrences`;
--> statement-breakpoint
DROP TABLE `recurrences`;
--> statement-breakpoint
ALTER TABLE `__new_recurrences` RENAME TO `recurrences`;
--> statement-breakpoint
UPDATE `transactions` SET `recurrence_id` = (SELECT l.`recurrence_id` FROM `__recurrence_links` l WHERE l.`transaction_id` = `transactions`.`id`) WHERE `id` IN (SELECT `transaction_id` FROM `__recurrence_links`);
--> statement-breakpoint
DROP TABLE `__recurrence_links`;
--> statement-breakpoint
CREATE INDEX `recurrences_type_idx` ON `recurrences` (`type`);
