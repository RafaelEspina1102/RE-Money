CREATE TABLE `trash` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`kind` text NOT NULL,
	`title` text NOT NULL,
	`subtitle` text,
	`amount_minor` integer,
	`payload` text NOT NULL,
	`hidden` integer DEFAULT false NOT NULL,
	`created_at` integer NOT NULL,
	`expires_at` integer NOT NULL,
	CONSTRAINT "trash_expiry_after_creation" CHECK(expires_at > created_at)
);
--> statement-breakpoint
CREATE INDEX `trash_expires_idx` ON `trash` (expires_at);