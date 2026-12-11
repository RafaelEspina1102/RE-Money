-- Secured credit cards: the security deposit is a lent debt linked to the credit account.
-- Hand-fixed: drizzle-kit drops ON DELETE from ALTER TABLE ... REFERENCES.
ALTER TABLE `debts` ADD `secured_account_id` integer REFERENCES accounts(id) ON DELETE set null;--> statement-breakpoint
CREATE UNIQUE INDEX `debts_secured_account_unique` ON `debts` (secured_account_id) WHERE secured_account_id IS NOT NULL;
