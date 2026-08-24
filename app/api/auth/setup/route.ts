import { env } from 'cloudflare:workers';
import { ensureDatabase } from '@/db/setup';
import { createSession, hashPassword, sameOrigin, validLoginId, validPassword } from '../../_auth';

export async function POST(request:Request) {
  if (!sameOrigin(request)) return Response.json({ error:'Yêu cầu không hợp lệ.' }, { status:403 });
  await ensureDatabase();
  const configured = await env.DB.prepare("SELECT id FROM users WHERE role='ADMIN' AND password_hash IS NOT NULL LIMIT 1").first();
  if (configured) return Response.json({ error:'Tài khoản Admin đã được khởi tạo.' }, { status:409 });
  const body = await request.json() as { loginId?:string; password?:string };
  const loginId = body.loginId?.trim(); const password = body.password ?? '';
  if (!loginId || !validLoginId(loginId)) return Response.json({ error:'ID gồm 4–32 ký tự: chữ, số, dấu chấm, gạch ngang hoặc gạch dưới.' }, { status:400 });
  if (!validPassword(password)) return Response.json({ error:'Mật khẩu cần từ 10 đến 128 ký tự.' }, { status:400 });
  const duplicate = await env.DB.prepare(`SELECT id FROM users WHERE lower(username)=lower(?) UNION SELECT id FROM partners WHERE lower(username)=lower(?) LIMIT 1`).bind(loginId, loginId).first();
  if (duplicate) return Response.json({ error:'ID đăng nhập đã được sử dụng.' }, { status:409 });
  const credentials = await hashPassword(password); const now = new Date().toISOString();
  const existing = await env.DB.prepare("SELECT id FROM users WHERE role='ADMIN' ORDER BY created_at LIMIT 1").first<{ id:string }>();
  const userId = existing?.id ?? crypto.randomUUID();
  if (existing) {
    await env.DB.prepare('UPDATE users SET username=?,password_hash=?,password_salt=?,password_iterations=?,active=1 WHERE id=?').bind(loginId, credentials.hash, credentials.salt, credentials.iterations, userId).run();
  } else {
    await env.DB.prepare("INSERT INTO users (id,email,username,password_hash,password_salt,password_iterations,role,active,created_at) VALUES (?,?,?,?,?,?,'ADMIN',1,?)").bind(userId, `${loginId}@local.invalid`, loginId, credentials.hash, credentials.salt, credentials.iterations, now).run();
  }
  return Response.json({ success:true }, { headers:{ 'Set-Cookie':await createSession(userId, request), 'Cache-Control':'no-store' } });
}
