import { integer, real, sqliteTable, text, uniqueIndex } from 'drizzle-orm/sqlite-core';

export const users = sqliteTable('users', {
  id: text('id').primaryKey(), email: text('email').notNull(), username: text('username'),
  passwordHash: text('password_hash'), passwordSalt: text('password_salt'), passwordIterations: integer('password_iterations'),
  role: text('role', { enum: ['ADMIN', 'PARTNER'] }).notNull(),
  active: integer('active', { mode: 'boolean' }).notNull().default(true), lastLoginAt: text('last_login_at'), createdAt: text('created_at').notNull(),
}, (table) => [uniqueIndex('idx_users_username').on(table.username)]);

export const authSessions = sqliteTable('auth_sessions', {
  id: text('id').primaryKey(), userId: text('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
  expiresAt: text('expires_at').notNull(), createdAt: text('created_at').notNull(),
});

export const authAttempts = sqliteTable('auth_attempts', {
  id: text('id').primaryKey(), attemptCount: integer('attempt_count').notNull().default(0),
  windowStartedAt: text('window_started_at').notNull(), blockedUntil: text('blocked_until'),
});

export const partners = sqliteTable('partners', {
  id: text('id').primaryKey(), userId: text('user_id').references(() => users.id), username: text('username').notNull(),
  displayName: text('display_name').notNull(), invoicePrefix: text('invoice_prefix').notNull(), tagline: text('tagline'),
  logoUrl: text('logo_url'), phone: text('phone'), email: text('email'), address: text('address'), taxCode: text('tax_code'), signerName: text('signer_name'),
  signatureUrl: text('signature_url'), bankName: text('bank_name'), bankAccount: text('bank_account'), bankAccountName: text('bank_account_name'), qrUrl: text('qr_url'),
  invoiceLimit: integer('invoice_limit').notNull().default(0), invoiceUsed: integer('invoice_used').notNull().default(0),
  active: integer('active', { mode: 'boolean' }).notNull().default(true), createdAt: text('created_at').notNull(), updatedAt: text('updated_at').notNull(),
}, (table) => [uniqueIndex('idx_partners_user_id').on(table.userId)]);

export const invoices = sqliteTable('invoices', {
  id: text('id').primaryKey(), partnerId: text('partner_id').notNull().references(() => partners.id),
  invoiceNumber: text('invoice_number').notNull(), invoiceDate: text('invoice_date').notNull(), customerName: text('customer_name').notNull(),
  taxCode: text('tax_code'), phone: text('phone'), address: text('address'), subtotal: real('subtotal').notNull(),
  discountType: text('discount_type').notNull(), discountValue: real('discount_value').notNull(), discountAmount: real('discount_amount').notNull(), total: real('total').notNull(),
  exported: integer('exported', { mode: 'boolean' }).notNull().default(false), exportedAt: text('exported_at'),
  issuerName: text('issuer_name').notNull(), issuerLogo: text('issuer_logo'), issuerTagline: text('issuer_tagline'), issuerPhone: text('issuer_phone'), issuerEmail: text('issuer_email'), issuerAddress: text('issuer_address'), issuerTaxCode: text('issuer_tax_code'),
  signerName: text('signer_name'), signatureUrl: text('signature_url'), bankName: text('bank_name'), bankAccount: text('bank_account'), bankAccountName: text('bank_account_name'), qrUrl: text('qr_url'),
  createdAt: text('created_at').notNull(), updatedAt: text('updated_at').notNull(),
}, (table) => [uniqueIndex('idx_invoices_number').on(table.invoiceNumber)]);

export const invoiceItems = sqliteTable('invoice_items', {
  id: text('id').primaryKey(), invoiceId: text('invoice_id').notNull().references(() => invoices.id, { onDelete: 'cascade' }),
  name: text('name').notNull(), quantity: real('quantity').notNull(), unitPrice: real('unit_price').notNull(), total: real('total').notNull(),
});

export const quotaLogs = sqliteTable('quota_logs', {
  id: text('id').primaryKey(), partnerId: text('partner_id').notNull().references(() => partners.id), amount: integer('amount').notNull(),
  oldLimit: integer('old_limit').notNull(), newLimit: integer('new_limit').notNull(), note: text('note'), createdBy: text('created_by').notNull(), createdAt: text('created_at').notNull(),
});
