import { adminDb } from '@/lib/firebase-admin';
import { currentIdentity } from '../_auth';

export const dynamic = 'force-dynamic';

export async function GET(request:Request) {
  const identity = await currentIdentity(request);
  if (!identity) return Response.json({ error:'Bạn cần đăng nhập.' }, { status:401 });
  const partnerSnapshot = identity.role === 'ADMIN'
    ? await adminDb.collection('partners').get()
    : await adminDb.collection('partners').where('user_id', '==', identity.id).get();
  const partners = partnerSnapshot.docs.map((document) => ({ id:document.id, ...document.data() })) as Array<Record<string,unknown>>;
  partners.sort((left, right) => String(right.created_at ?? '').localeCompare(String(left.created_at ?? '')));
  const activePartnerId = String(partners[0]?.id ?? '');
  let invoices:Array<Record<string,unknown>> = [];
  let quotaLogs:Array<Record<string,unknown>> = [];
  if (activePartnerId) {
    const invoiceSnapshot = await adminDb.collection('invoices').where('partner_id', '==', activePartnerId).limit(100).get();
    invoices = invoiceSnapshot.docs.map((document) => ({ id:document.id, ...document.data() }));
    invoices.sort((left, right) => String(right.created_at ?? '').localeCompare(String(left.created_at ?? '')));
    if (identity.role === 'ADMIN') {
      const logSnapshot = await adminDb.collection('quotaLogs').where('partner_id', '==', activePartnerId).limit(20).get();
      quotaLogs = logSnapshot.docs.map((document) => ({ id:document.id, ...document.data() }));
      quotaLogs.sort((left, right) => String(right.created_at ?? '').localeCompare(String(left.created_at ?? '')));
    }
  }
  return Response.json({ user:identity, role:identity.role, partners, activePartnerId, invoices, quotaLogs }, { headers:{ 'Cache-Control':'no-store' } });
}
