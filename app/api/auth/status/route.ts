import { adminDb } from '@/lib/firebase-admin';
import { currentIdentity } from '../../_auth';

export const dynamic = 'force-dynamic';

export async function GET(request:Request) {
  const [identity, setup] = await Promise.all([currentIdentity(request), adminDb.collection('system').doc('setup').get()]);
  return Response.json({ authenticated:Boolean(identity), user:identity, setupRequired:!setup.exists }, { headers:{ 'Cache-Control':'no-store' } });
}
