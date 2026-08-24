import { env } from 'cloudflare:workers';

let ready: Promise<void> | null = null;
export function ensureDatabase() { ready ??= initialize(); return ready; }

async function initialize() {
  const db = env.DB;
  const statements = [
    `CREATE TABLE IF NOT EXISTS users (id TEXT PRIMARY KEY, email TEXT NOT NULL, role TEXT NOT NULL CHECK(role IN ('ADMIN','PARTNER')), active INTEGER NOT NULL DEFAULT 1, created_at TEXT NOT NULL)`,
    `CREATE TABLE IF NOT EXISTS auth_sessions (id TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE, expires_at TEXT NOT NULL, created_at TEXT NOT NULL)`,
    `CREATE TABLE IF NOT EXISTS auth_attempts (id TEXT PRIMARY KEY, attempt_count INTEGER NOT NULL DEFAULT 0, window_started_at TEXT NOT NULL, blocked_until TEXT)`,
    `CREATE TABLE IF NOT EXISTS partners (id TEXT PRIMARY KEY, user_id TEXT UNIQUE REFERENCES users(id), username TEXT NOT NULL, display_name TEXT NOT NULL, invoice_prefix TEXT NOT NULL, tagline TEXT, logo_url TEXT, phone TEXT, email TEXT, address TEXT, tax_code TEXT, signer_name TEXT, signature_url TEXT, bank_name TEXT, bank_account TEXT, bank_account_name TEXT, qr_url TEXT, invoice_limit INTEGER NOT NULL DEFAULT 0, invoice_used INTEGER NOT NULL DEFAULT 0, active INTEGER NOT NULL DEFAULT 1, created_at TEXT NOT NULL, updated_at TEXT NOT NULL)`,
    `CREATE TABLE IF NOT EXISTS invoices (id TEXT PRIMARY KEY, partner_id TEXT NOT NULL REFERENCES partners(id), invoice_number TEXT NOT NULL UNIQUE, invoice_date TEXT NOT NULL, customer_name TEXT NOT NULL, tax_code TEXT, phone TEXT, address TEXT, subtotal REAL NOT NULL, discount_type TEXT NOT NULL, discount_value REAL NOT NULL, discount_amount REAL NOT NULL, total REAL NOT NULL, exported INTEGER NOT NULL DEFAULT 0, exported_at TEXT, issuer_name TEXT NOT NULL, issuer_logo TEXT, issuer_tagline TEXT, issuer_phone TEXT, issuer_email TEXT, issuer_address TEXT, issuer_tax_code TEXT, signer_name TEXT, signature_url TEXT, bank_name TEXT, bank_account TEXT, bank_account_name TEXT, qr_url TEXT, created_at TEXT NOT NULL, updated_at TEXT NOT NULL)`,
    `CREATE TABLE IF NOT EXISTS invoice_items (id TEXT PRIMARY KEY, invoice_id TEXT NOT NULL REFERENCES invoices(id) ON DELETE CASCADE, name TEXT NOT NULL, quantity REAL NOT NULL, unit_price REAL NOT NULL, total REAL NOT NULL)`,
    `CREATE TABLE IF NOT EXISTS quota_logs (id TEXT PRIMARY KEY, partner_id TEXT NOT NULL REFERENCES partners(id), amount INTEGER NOT NULL, old_limit INTEGER NOT NULL, new_limit INTEGER NOT NULL, note TEXT, created_by TEXT NOT NULL, created_at TEXT NOT NULL)`,
    `CREATE INDEX IF NOT EXISTS idx_invoices_partner_created ON invoices(partner_id, created_at DESC)`,
    `CREATE INDEX IF NOT EXISTS idx_invoices_search ON invoices(partner_id, invoice_number, customer_name, phone)`,
    `CREATE INDEX IF NOT EXISTS idx_items_invoice ON invoice_items(invoice_id)`,
    `CREATE INDEX IF NOT EXISTS idx_auth_sessions_user ON auth_sessions(user_id)`,
    `CREATE INDEX IF NOT EXISTS idx_auth_sessions_expires ON auth_sessions(expires_at)`,
  ];
  await db.batch(statements.map((sql) => db.prepare(sql)));
  await ensureColumns(db, 'users', { username:'TEXT', password_hash:'TEXT', password_salt:'TEXT', password_iterations:'INTEGER', last_login_at:'TEXT' });
  await ensureColumns(db, 'partners', { logo_url:'TEXT', signature_url:'TEXT', qr_url:'TEXT' });
  await ensureColumns(db, 'invoices', { issuer_logo:'TEXT', issuer_email:'TEXT', issuer_tax_code:'TEXT', signature_url:'TEXT', qr_url:'TEXT' });
  await db.prepare('CREATE UNIQUE INDEX IF NOT EXISTS idx_users_username ON users(username) WHERE username IS NOT NULL').run();
  const now = new Date().toISOString();
  await db.prepare(`INSERT OR IGNORE INTO users (id,email,role,active,created_at) VALUES ('demo-partner-user','hello@example.com','PARTNER',1,?)`).bind(now).run();
  await db.prepare(`INSERT OR IGNORE INTO partners (id,user_id,username,display_name,invoice_prefix,tagline,phone,email,address,tax_code,signer_name,bank_name,bank_account,bank_account_name,invoice_limit,invoice_used,active,created_at,updated_at) VALUES ('demo-partner','demo-partner-user','demo.partner','CỬA HÀNG MẪU MINH AN','DEMO',NULL,'0900 000 000','hello@example.com','123 Đường Mẫu, Hà Nội, Việt Nam',NULL,'Nguyễn Văn A','NGÂN HÀNG MẪU','0000 000 000','NGUYEN VAN A',100,0,1,?,?)`).bind(now, now).run();
  await db.prepare('PRAGMA optimize').run();
}

async function ensureColumns(db: D1Database, table: string, columns: Record<string, string>) {
  const info = await db.prepare(`PRAGMA table_info(${table})`).all<{ name:string }>();
  const existing = new Set(info.results.map((column) => column.name));
  for (const [name, type] of Object.entries(columns)) {
    if (!existing.has(name)) {
      try { await db.prepare(`ALTER TABLE ${table} ADD COLUMN ${name} ${type}`).run(); }
      catch (error) { if (!String(error).toLowerCase().includes('duplicate column')) throw error; }
    }
  }
}
