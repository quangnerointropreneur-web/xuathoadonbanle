import { env } from 'cloudflare:workers';
import { ensureDatabase } from '@/db/setup';
import { currentIdentity } from '../_auth';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  const identity = await currentIdentity(request);
  if (!identity) return Response.json({ error: 'Bạn cần đăng nhập.' }, { status: 401 });
  await ensureDatabase();
  const db = env.DB;
  const user = await db.prepare('SELECT id,email,username,role,active FROM users WHERE id=?').bind(identity.id).first<{ id:string; email:string; username:string; role:string; active:number }>();
  if (!user) return Response.json({ error:'Tài khoản không tồn tại.' }, { status:401 });
  if (!user.active) return Response.json({ error: 'Tài khoản đã bị khóa.' }, { status: 403 });

  const isAdmin = user.role === 'ADMIN';
  const partners = isAdmin
    ? (await db.prepare('SELECT * FROM partners ORDER BY created_at DESC').all()).results
    : (await db.prepare('SELECT * FROM partners WHERE user_id=?').bind(user.id).all()).results;
  const partnerIds = partners.map((partner) => String((partner as Record<string, unknown>).id));
  const activePartnerId = partnerIds[0] ?? '';
  const invoices = activePartnerId
    ? (await db.prepare('SELECT id,invoice_number,invoice_date,customer_name,phone,total,exported,exported_at FROM invoices WHERE partner_id=? ORDER BY created_at DESC LIMIT 100').bind(activePartnerId).all()).results
    : [];
  const logs = isAdmin && activePartnerId
    ? (await db.prepare('SELECT * FROM quota_logs WHERE partner_id=? ORDER BY created_at DESC LIMIT 20').bind(activePartnerId).all()).results
    : [];
  return Response.json({ user, role: user.role, partners, activePartnerId, invoices, quotaLogs: logs });
}
