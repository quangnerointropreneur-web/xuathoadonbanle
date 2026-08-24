import { env } from 'cloudflare:workers';
import { ensureDatabase } from '@/db/setup';
import { currentIdentity } from '../../_auth';

export async function POST(request: Request) {
  const identity = await currentIdentity(request);
  if (!identity) return Response.json({ error: 'Bạn cần đăng nhập.' }, { status: 401 });
  await ensureDatabase();
  const db = env.DB;
  const user = await db.prepare('SELECT role,active FROM users WHERE id=?').bind(identity.id).first<{ role:string; active:number }>();
  if (!user?.active || user.role !== 'ADMIN') return Response.json({ error: 'Chỉ quản trị viên được thay đổi quota.' }, { status: 403 });
  const body = await request.json() as { partnerId?: string; amount?: number; note?: string };
  const amount = Math.trunc(Number(body.amount ?? 0));
  if (!body.partnerId || amount <= 0) return Response.json({ error: 'Số lượt cấp thêm phải lớn hơn 0.' }, { status: 400 });
  const partner = await db.prepare('SELECT invoice_limit FROM partners WHERE id=?').bind(body.partnerId).first<{ invoice_limit:number }>();
  if (!partner) return Response.json({ error: 'Không tìm thấy đối tác.' }, { status: 404 });
  const next = Number(partner.invoice_limit) + amount;
  const now = new Date().toISOString();
  await db.batch([
    db.prepare('UPDATE partners SET invoice_limit=?,updated_at=? WHERE id=?').bind(next, now, body.partnerId),
    db.prepare('INSERT INTO quota_logs (id,partner_id,amount,old_limit,new_limit,note,created_by,created_at) VALUES (?,?,?,?,?,?,?,?)').bind(crypto.randomUUID(), body.partnerId, amount, partner.invoice_limit, next, body.note || 'Admin cấp thêm lượt', identity.id, now),
  ]);
  return Response.json({ invoiceLimit: next });
}
