import { env } from 'cloudflare:workers';
import { ensureDatabase } from '@/db/setup';

const SESSION_DAYS = 7;
const PASSWORD_ITERATIONS = 600_000;

export type Identity = { id:string; username:string; role:'ADMIN'|'PARTNER'; active:number };

export async function currentIdentity(request: Request): Promise<Identity | null> {
  await ensureDatabase();
  const token = readCookie(request, '__Host-invoice_session') ?? readCookie(request, 'invoice_session');
  if (!token) return null;
  const sessionId = await sha256(token);
  const now = new Date().toISOString();
  const user = await env.DB.prepare(`SELECT u.id,u.username,u.role,u.active FROM auth_sessions s JOIN users u ON u.id=s.user_id WHERE s.id=? AND s.expires_at>?`).bind(sessionId, now).first<Identity>();
  if (!user?.active || !user.username) return null;
  return user;
}

export async function hashPassword(password: string) {
  const salt = randomToken(16);
  const hash = await derivePassword(password, salt, PASSWORD_ITERATIONS);
  return { hash, salt, iterations:PASSWORD_ITERATIONS };
}

export async function verifyPassword(password:string, salt:string, expected:string, iterations:number) {
  const actual = await derivePassword(password, salt, iterations);
  const left = fromBase64Url(actual); const right = fromBase64Url(expected);
  if (left.length !== right.length) return false;
  let different = 0;
  for (let index = 0; index < left.length; index += 1) different |= left[index] ^ right[index];
  return different === 0;
}

export async function createSession(userId:string, request:Request) {
  const token = randomToken(32); const id = await sha256(token);
  const now = new Date(); const expires = new Date(now.getTime() + SESSION_DAYS * 86400000);
  await env.DB.batch([
    env.DB.prepare('DELETE FROM auth_sessions WHERE expires_at<=?').bind(now.toISOString()),
    env.DB.prepare('INSERT INTO auth_sessions (id,user_id,expires_at,created_at) VALUES (?,?,?,?)').bind(id, userId, expires.toISOString(), now.toISOString()),
    env.DB.prepare('UPDATE users SET last_login_at=? WHERE id=?').bind(now.toISOString(), userId),
  ]);
  return sessionCookie(request, token, SESSION_DAYS * 86400);
}

export async function destroySession(request:Request) {
  await ensureDatabase();
  const token = readCookie(request, '__Host-invoice_session') ?? readCookie(request, 'invoice_session');
  if (token) await env.DB.prepare('DELETE FROM auth_sessions WHERE id=?').bind(await sha256(token)).run();
  return sessionCookie(request, '', 0);
}

export function validLoginId(value:string) { return /^[a-zA-Z0-9._-]{4,32}$/.test(value); }
export function validPassword(value:string) { return value.length >= 10 && value.length <= 128; }
export function sameOrigin(request:Request) {
  const origin = request.headers.get('origin');
  return !origin || origin === new URL(request.url).origin;
}

export async function loginAttemptKey(request:Request, loginId:string) {
  const address = request.headers.get('cf-connecting-ip') ?? request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ?? 'unknown';
  return sha256(`${loginId.toLowerCase()}:${address}`);
}

function readCookie(request:Request, name:string) {
  const cookie = request.headers.get('cookie') ?? '';
  for (const part of cookie.split(';')) {
    const [key, ...value] = part.trim().split('=');
    if (key === name) return value.join('=');
  }
  return null;
}

function sessionCookie(request:Request, value:string, maxAge:number) {
  const secure = new URL(request.url).protocol === 'https:';
  const name = secure ? '__Host-invoice_session' : 'invoice_session';
  return `${name}=${value}; Path=/; Max-Age=${maxAge}; HttpOnly; SameSite=Strict${secure ? '; Secure' : ''}`;
}

async function derivePassword(password:string, salt:string, iterations:number) {
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(password), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits({ name:'PBKDF2', hash:'SHA-256', salt:fromBase64Url(salt), iterations }, key, 256);
  return toBase64Url(new Uint8Array(bits));
}

async function sha256(value:string) {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(value));
  return toBase64Url(new Uint8Array(digest));
}

function randomToken(size:number) { const bytes = new Uint8Array(size); crypto.getRandomValues(bytes); return toBase64Url(bytes); }
function toBase64Url(bytes:Uint8Array) { return btoa(String.fromCharCode(...bytes)).replaceAll('+','-').replaceAll('/','_').replace(/=+$/,''); }
function fromBase64Url(value:string) { const base64 = value.replaceAll('-','+').replaceAll('_','/').padEnd(Math.ceil(value.length / 4) * 4, '='); return Uint8Array.from(atob(base64), (character) => character.charCodeAt(0)); }
