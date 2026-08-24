import { adminDb } from '@/lib/firebase-admin';
import { validRecordId } from '@/lib/account';
import { currentIdentity, sameOrigin } from '../../_auth';

export async function POST(request:Request) {
  if (!sameOrigin(request)) return Response.json({ error:'Yêu cầu không hợp lệ.' }, { status:403 });
  const identity = await currentIdentity(request);
  if (identity?.role !== 'ADMIN') return Response.json({ error:'Chỉ quản trị viên được thay đổi quota.' }, { status:403 });
  const body = await request.json() as { partnerId?:string; amount?:number; note?:string };
  const amount = Math.trunc(Number(body.amount ?? 0));
  if (!body.partnerId || !validRecordId(body.partnerId) || amount <= 0 || amount > 1_000_000) return Response.json({ error:'Đối tác hoặc số lượt cấp thêm không hợp lệ.' }, { status:400 });
  const reference = adminDb.collection('partners').doc(body.partnerId); const now = new Date().toISOString();
  try {
    const next = await adminDb.runTransaction(async (transaction) => {
      const snapshot = await transaction.get(reference);
      if (!snapshot.exists) throw new Error('missing');
      const oldLimit = Number(snapshot.data()?.invoice_limit ?? 0); const newLimit = oldLimit + amount;
      transaction.update(reference, { invoice_limit:newLimit, updated_at:now });
      transaction.create(adminDb.collection('quotaLogs').doc(), { partner_id:body.partnerId, amount, old_limit:oldLimit, new_limit:newLimit, note:body.note?.trim().slice(0, 200) || 'Admin cấp thêm lượt', created_by:identity.id, created_at:now });
      return newLimit;
    });
    return Response.json({ invoiceLimit:next });
  } catch { return Response.json({ error:'Không tìm thấy đối tác.' }, { status:404 }); }
}
