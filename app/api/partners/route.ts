import { env } from 'cloudflare:workers';
import { ensureDatabase } from '@/db/setup';
import { currentIdentity, hashPassword, validLoginId, validPassword } from '../_auth';

async function requireAdmin(request: Request) {
  const identity = await currentIdentity(request);
  if (!identity) return null;
  await ensureDatabase();
  const user = await env.DB.prepare("SELECT id FROM users WHERE id=? AND role='ADMIN' AND active=1").bind(identity.id).first();
  return user ? identity : null;
}

export async function POST(request: Request) {
  const admin = await requireAdmin(request);
  if (!admin) return Response.json({ error:'Chỉ quản trị viên được tạo đối tác.' }, { status:403 });
  const body = await request.json() as { username?:string; password?:string; email?:string; displayName?:string; prefix?:string; invoiceLimit?:number };
  const username = body.username?.trim(); const email = body.email?.trim().toLowerCase(); const displayName = body.displayName?.trim();
  const prefix = body.prefix?.trim().toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 10);
  const invoiceLimit = Math.max(0, Math.trunc(Number(body.invoiceLimit ?? 0)));
  const password = body.password ?? '';
  if (!username || !displayName || !prefix) return Response.json({ error:'Vui lòng nhập đủ tên hiển thị, ID đăng nhập và prefix.' }, { status:400 });
  if (!validLoginId(username)) return Response.json({ error:'ID gồm 4–32 ký tự: chữ, số, dấu chấm, gạch ngang hoặc gạch dưới.' }, { status:400 });
  if (!validPassword(password)) return Response.json({ error:'Mật khẩu cần từ 10 đến 128 ký tự.' }, { status:400 });
  const existing = await env.DB.prepare(`SELECT id FROM users WHERE lower(username)=lower(?) UNION SELECT id FROM partners WHERE lower(username)=lower(?) LIMIT 1`).bind(username, username).first();
  if (existing) return Response.json({ error:'ID đăng nhập đã được sử dụng.' }, { status:409 });
  const now = new Date().toISOString(); const id = crypto.randomUUID(); const userId = crypto.randomUUID(); const credentials = await hashPassword(password);
  await env.DB.batch([
    env.DB.prepare(`INSERT INTO users (id,email,username,password_hash,password_salt,password_iterations,role,active,created_at) VALUES (?,?,?,?,?,?,'PARTNER',1,?)`).bind(userId, email || `${username}@local.invalid`, username, credentials.hash, credentials.salt, credentials.iterations, now),
    env.DB.prepare(`INSERT INTO partners (id,user_id,username,display_name,invoice_prefix,email,invoice_limit,invoice_used,active,created_at,updated_at) VALUES (?,?,?,?,?,?,?,0,1,?,?)`).bind(id, userId, username, displayName, prefix, email || null, invoiceLimit, now, now),
  ]);
  if (invoiceLimit > 0) await env.DB.prepare('INSERT INTO quota_logs (id,partner_id,amount,old_limit,new_limit,note,created_by,created_at) VALUES (?,?,?,?,?,?,?,?)').bind(crypto.randomUUID(), id, invoiceLimit, 0, invoiceLimit, 'Quota khởi tạo', admin.id, now).run();
  return Response.json({ partnerId:id }, { status:201 });
}

export async function PATCH(request: Request) {
  const identity = await currentIdentity(request);
  if (!identity) return Response.json({ error:'Bạn cần đăng nhập.' }, { status:401 });
  await ensureDatabase();
  const user = await env.DB.prepare('SELECT id,role,active FROM users WHERE id=?').bind(identity.id).first<{ id:string; role:string; active:number }>();
  if (!user?.active) return Response.json({ error:'Tài khoản không hoạt động.' }, { status:403 });
  if (user.role !== 'ADMIN') return Response.json({ error:'Chỉ quản trị viên được chỉnh cấu hình hóa đơn.' }, { status:403 });
  const body = await request.json() as {
    partnerId?:string; active?:boolean; password?:string; branding?: { displayName?:string; prefix?:string; tagline?:string; logoUrl?:string; phone?:string; email?:string;
      address?:string; taxCode?:string; signerName?:string; signatureUrl?:string; bankName?:string; bankAccount?:string; bankAccountName?:string; qrUrl?:string };
  };
  if (!body.partnerId) return Response.json({ error:'Thiếu thông tin đối tác.' }, { status:400 });
  const partner = await env.DB.prepare('SELECT id,user_id,username,email FROM partners WHERE id=?').bind(body.partnerId).first<{ id:string; user_id:string|null; username:string; email:string|null }>();
  if (!partner) return Response.json({ error:'Không tìm thấy đối tác.' }, { status:404 });
  let result;
  if (body.password !== undefined) {
    if (!validPassword(body.password)) return Response.json({ error:'Mật khẩu cần từ 10 đến 128 ký tự.' }, { status:400 });
    const credentials = await hashPassword(body.password); let userId = partner.user_id;
    if (!userId) {
      userId = crypto.randomUUID(); const now = new Date().toISOString();
      await env.DB.batch([
        env.DB.prepare(`INSERT INTO users (id,email,username,password_hash,password_salt,password_iterations,role,active,created_at) VALUES (?,?,?,?,?,?,'PARTNER',1,?)`).bind(userId, partner.email || `${partner.username}@local.invalid`, partner.username, credentials.hash, credentials.salt, credentials.iterations, now),
        env.DB.prepare('UPDATE partners SET user_id=?,updated_at=? WHERE id=?').bind(userId, now, body.partnerId),
      ]);
    } else {
      await env.DB.batch([
        env.DB.prepare('UPDATE users SET username=?,password_hash=?,password_salt=?,password_iterations=? WHERE id=?').bind(partner.username, credentials.hash, credentials.salt, credentials.iterations, userId),
        env.DB.prepare('DELETE FROM auth_sessions WHERE user_id=?').bind(userId),
      ]);
    }
    result = { meta:{ changes:1 } };
  } else if (body.branding) {
    const branding = body.branding;
    const displayName = branding.displayName?.trim();
    const prefix = branding.prefix?.trim().toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 10);
    if (!displayName || !prefix) return Response.json({ error:'Tên hiển thị và prefix không được để trống.' }, { status:400 });
    result = await env.DB.prepare(`UPDATE partners SET display_name=?,invoice_prefix=?,tagline=?,logo_url=?,phone=?,email=?,address=?,tax_code=?,signer_name=?,signature_url=?,bank_name=?,bank_account=?,bank_account_name=?,qr_url=?,updated_at=? WHERE id=?`).bind(
      displayName, prefix, clean(branding.tagline), clean(branding.logoUrl), clean(branding.phone), clean(branding.email), clean(branding.address), clean(branding.taxCode),
      clean(branding.signerName), clean(branding.signatureUrl), clean(branding.bankName), clean(branding.bankAccount), clean(branding.bankAccountName), clean(branding.qrUrl), new Date().toISOString(), body.partnerId,
    ).run();
  } else if (typeof body.active === 'boolean') {
    const now = new Date().toISOString();
    const results = await env.DB.batch([
      env.DB.prepare('UPDATE partners SET active=?,updated_at=? WHERE id=?').bind(body.active ? 1 : 0, now, body.partnerId),
      env.DB.prepare('UPDATE users SET active=? WHERE id=?').bind(body.active ? 1 : 0, partner.user_id),
      ...(body.active ? [] : [env.DB.prepare('DELETE FROM auth_sessions WHERE user_id=?').bind(partner.user_id)]),
    ]);
    result = results[0];
  } else {
    return Response.json({ error:'Dữ liệu cập nhật không hợp lệ.' }, { status:400 });
  }
  if (!result.meta.changes) return Response.json({ error:'Không tìm thấy đối tác.' }, { status:404 });
  return Response.json({ saved:true, active:body.active });
}

function clean(value?: string) { const text = value?.trim(); return text ? text : null; }
