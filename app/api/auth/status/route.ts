import { env } from 'cloudflare:workers';
import { ensureDatabase } from '@/db/setup';
import { currentIdentity } from '../../_auth';

export const dynamic = 'force-dynamic';

export async function GET(request:Request) {
  await ensureDatabase();
  const identity = await currentIdentity(request);
  const admin = await env.DB.prepare("SELECT id FROM users WHERE role='ADMIN' AND password_hash IS NOT NULL LIMIT 1").first();
  return Response.json({ authenticated:Boolean(identity), user:identity, setupRequired:!admin }, { headers:{ 'Cache-Control':'no-store' } });
}
