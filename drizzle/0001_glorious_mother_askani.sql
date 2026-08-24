ALTER TABLE `invoices` ADD `issuer_logo` text;--> statement-breakpoint
ALTER TABLE `invoices` ADD `issuer_email` text;--> statement-breakpoint
ALTER TABLE `invoices` ADD `issuer_tax_code` text;--> statement-breakpoint
ALTER TABLE `invoices` ADD `signature_url` text;--> statement-breakpoint
ALTER TABLE `invoices` ADD `qr_url` text;--> statement-breakpoint
ALTER TABLE `partners` ADD `logo_url` text;--> statement-breakpoint
ALTER TABLE `partners` ADD `signature_url` text;--> statement-breakpoint
ALTER TABLE `partners` ADD `qr_url` text;