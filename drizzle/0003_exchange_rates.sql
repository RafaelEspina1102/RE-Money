CREATE TABLE `exchange_rates` (
	`currency` text NOT NULL,
	`home_currency` text NOT NULL,
	`rate_date` text NOT NULL,
	`rate_scaled` integer NOT NULL,
	`source` text NOT NULL,
	`published_on` text,
	`fetched_at` integer NOT NULL,
	PRIMARY KEY(`currency`, `home_currency`, `rate_date`),
	CONSTRAINT "exchange_rates_positive" CHECK(rate_scaled > 0),
	CONSTRAINT "exchange_rates_source" CHECK(source IN ('frankfurter', 'exchangerate-api', 'manual'))
);
--> statement-breakpoint
CREATE INDEX `exchange_rates_lookup_idx` ON `exchange_rates` (currency,home_currency,rate_date);--> statement-breakpoint
ALTER TABLE `recurrences` ADD `currency_code` text;--> statement-breakpoint
ALTER TABLE `transactions` ADD `original_currency` text;--> statement-breakpoint
ALTER TABLE `transactions` ADD `original_amount_minor` integer;--> statement-breakpoint
ALTER TABLE `transactions` ADD `exchange_rate_scaled` integer;--> statement-breakpoint
ALTER TABLE `transactions` ADD `rate_date` text;