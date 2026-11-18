-- Credit accounts (accounts.kind) and credits created from them.
-- Hand-fixed: drizzle-kit drops ON DELETE from ALTER TABLE ... REFERENCES.
ALTER TABLE `accounts` ADD `kind` text DEFAULT 'cash' NOT NULL;--> statement-breakpoint
ALTER TABLE `credits` ADD `account_id` integer REFERENCES accounts(id) ON DELETE restrict;--> statement-breakpoint
ALTER TABLE `credits` ADD `source_transaction_id` integer;--> statement-breakpoint
CREATE UNIQUE INDEX `credits_source_unique` ON `credits` (source_transaction_id) WHERE source_transaction_id IS NOT NULL;