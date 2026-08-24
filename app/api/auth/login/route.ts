import { env } from 'cloudflare:workers';
import { ensureDatabase } from '@/db/setup';
import { createSession, loginAttemptKey, sameOrigin, validLoginId, verifyPassword } from '../../_auth';

const MAX_ATTEMPTS = 5;
const WINDOW_MS = 15 * 60 * 1000;

export async function POST(request:Request) {
  if (!sameOrigin(request)) return Response.json({ error:'Yêu cầu không hợp lệ.' }, { status:403 });
  await ensureDatabase();
  const body = await request.json() as { loginId?:string; password?:string };
  const loginId = body.loginId?.trim() ?? ''; const password = body.password ?? '';
  if (!validLoginId(loginId) || !password) return Response.json({ error:'ID đăng nhập hoặc mật khẩu không đúng.' }, { status:401 });
  const attemptId = await loginAttemptKey(request, loginId); const now = new Date();
  const attempt = await env.DB.prepare('SELECT attempt_count,window_started_at,blocked_until FROM auth_attempts WHERE id=?').bind(attemptId).first<{ attempt_count:number; window_started_at:string; blocked_until:string|null }>();
  if (attempt?.blocked_until && new Date(attempt.blocked_until) > now) return Response.json({ error:'Đăng nhập tạm khóa do thử sai nhiều lần. Vui lòng thử lại sau 15 phút.' }, { status:429 });
  const user = await env.DB.prepare('SELECT id,active,password_hash,password_salt,password_iterations FROM users WHERE lower(username)=lower(?)').bind(loginId).first<{ id:string; active:number; password_hash:string|null; password_salt:string|null; password_iterations:number|null }>();
  const valid = Boolean(user?.active && user.password_hash && user.password_salt && user.password_iterations && await verifyPassword(password, user.password_salt, user.password_hash, user.password_iterations));
  if (!valid) {
    const windowStarted = attempt ? new Date(attempt.window_started_at) : now;
    const withinWindow = now.getTime() - windowStarted.getTime() < WINDOW_MS;
    const count = withinWindow ? Number(attempt?.attempt_count ?? 0) + 1 : 1;
    const blockedUntil = count >= MAX_ATTEMPTS ? new Date(now.getTime() + WINDOW_MS).toISOString() : null;
    await env.DB.prepare(`INSERT INTO auth_attempts (id,attempt_count,window_started_at,blocked_until) VALUES (?,?,?,?) ON CONFLICT(id) DO UPDATE SET attempt_count=excluded.attempt_count,window_started_at=excluded.window_started_at,blocked_until=excluded.blocked_until`).bind(attemptId, count, withinWindow ? windowStarted.toISOString() : now.toISOString(), blockedUntil).run();
    return Response.json({ error:'ID đăng nhập hoặc mật khẩu không đúng.' }, { status:401 });
  }
  await env.DB.prepare('DELETE FROM auth_attempts WHERE id=?').bind(attemptId).run();
  return Response.json({ success:true }, { headers:{ 'Set-Cookie':await createSession(user!.id, request), 'Cache-Control':'no-store' } });
}
