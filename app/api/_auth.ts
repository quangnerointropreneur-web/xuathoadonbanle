import { adminAuth, adminDb } from '@/lib/firebase-admin';

const SESSION_DAYS = 7;
export type Identity = { id:string; username:string; role:'ADMIN'|'PARTNER'; active:boolean };

export async function currentIdentity(request:Request): Promise<Identity | null> {
  const session = readCookie(request, '__Host-invoice_session') ?? readCookie(request, 'invoice_session');
  if (!session) return null;
  try {
    const decoded = await adminAuth.verifySessionCookie(session, true);
    const snapshot = await adminDb.collection('users').doc(decoded.uid).get();
    if (!snapshot.exists) return null;
    const user = snapshot.data() as { username?:string; role?:'ADMIN'|'PARTNER'; active?:boolean };
    if (!user.username || !user.role || user.active === false) return null;
    return { id:decoded.uid, username:user.username, role:user.role, active:true };
  } catch { return null; }
}

export async function createSession(idToken:string, request:Request) {
  const decoded = await adminAuth.verifyIdToken(idToken);
  const authAge = Date.now() / 1000 - Number(decoded.auth_time ?? 0);
  if (authAge > 5 * 60) throw new Error('stale-login');
  const user = await adminDb.collection('users').doc(decoded.uid).get();
  if (!user.exists || user.data()?.active === false) throw new Error('inactive-account');
  const expiresIn = SESSION_DAYS * 86400000;
  const session = await adminAuth.createSessionCookie(idToken, { expiresIn });
  return sessionCookie(request, session, SESSION_DAYS * 86400);
}

export function destroySession(request:Request) { return sessionCookie(request, '', 0); }
export function sameOrigin(request:Request) { const origin = request.headers.get('origin'); return !origin || origin === new URL(request.url).origin; }

function readCookie(request:Request, name:string) {
  const cookie = request.headers.get('cookie') ?? '';
  for (const part of cookie.split(';')) { const [key, ...value] = part.trim().split('='); if (key === name) return value.join('='); }
  return null;
}

function sessionCookie(request:Request, value:string, maxAge:number) {
  const secure = new URL(request.url).protocol === 'https:';
  const name = secure ? '__Host-invoice_session' : 'invoice_session';
  return `${name}=${value}; Path=/; Max-Age=${maxAge}; HttpOnly; SameSite=Strict${secure ? '; Secure' : ''}`;
}
