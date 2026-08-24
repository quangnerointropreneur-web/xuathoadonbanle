import { adminDb } from '@/lib/firebase-admin';
import { validRecordId } from '@/lib/account';
import { currentIdentity, sameOrigin } from '../../_auth';

type ExportBody = {
  partnerId?:string; invoiceDate?:string; customer?:{ name?:string; tax?:string; phone?:string; address?:string };
  items?:{ name?:string; quantity?:number; unitPrice?:number }[]; discountType?:'VND'|'%'; discountValue?:number;
};

export async function POST(request:Request) {
  if (!sameOrigin(request)) return Response.json({ error:'Yêu cầu không hợp lệ.' }, { status:403 });
  const identity = await currentIdentity(request);
  if (!identity) return Response.json({ error:'Bạn cần đăng nhập.' }, { status:401 });
  const body = await request.json() as ExportBody; const partnerId = String(body.partnerId ?? ''); const customer = body.customer ?? {};
  if (!validRecordId(partnerId)) return Response.json({ error:'Đối tác không hợp lệ.' }, { status:400 });
  if ((body.items?.length ?? 0) > 100) return Response.json({ error:'Mỗi hóa đơn hỗ trợ tối đa 100 sản phẩm.' }, { status:400 });
  const items = (body.items ?? []).filter((item) => item.name?.trim() && Number(item.quantity) > 0 && Number(item.unitPrice) >= 0).map((item) => ({ name:item.name!.trim().slice(0, 200), quantity:Number(item.quantity), unitPrice:Number(item.unitPrice), total:Number(item.quantity) * Number(item.unitPrice) })).filter((item) => Number.isSafeInteger(item.quantity) && Number.isSafeInteger(item.unitPrice) && Number.isSafeInteger(item.total) && item.quantity <= 1_000_000 && item.unitPrice <= 1_000_000_000_000);
  if (!customer.name?.trim() || customer.name.trim().length > 200) return Response.json({ error:'Vui lòng nhập tên khách hàng hợp lệ.' }, { status:400 });
  if (!items.length) return Response.json({ error:'Hóa đơn cần ít nhất một sản phẩm hợp lệ.' }, { status:400 });
  const subtotal = items.reduce((sum, item) => sum + item.total, 0); const discountValue = Math.max(0, Number(body.discountValue ?? 0));
  if (!Number.isSafeInteger(subtotal) || !Number.isFinite(discountValue)) return Response.json({ error:'Giá trị hóa đơn không hợp lệ.' }, { status:400 });
  const discountAmount = Math.min(subtotal, body.discountType === '%' ? subtotal * discountValue / 100 : discountValue); const total = subtotal - discountAmount;
  const now = new Date().toISOString(); const date = body.invoiceDate || now.slice(0, 10); const invoiceId = crypto.randomUUID();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || Number.isNaN(Date.parse(`${date}T00:00:00Z`))) return Response.json({ error:'Ngày lập hóa đơn không hợp lệ.' }, { status:400 });
  const reference = adminDb.collection('partners').doc(partnerId);
  try {
    const result = await adminDb.runTransaction(async (transaction) => {
      const snapshot = await transaction.get(reference);
      if (!snapshot.exists) throw new Error('missing');
      const partner = snapshot.data() as Record<string,unknown>;
      if (!partner.active) throw new Error('inactive');
      if (identity.role !== 'ADMIN' && partner.user_id !== identity.id) throw new Error('forbidden');
      const used = Number(partner.invoice_used ?? 0); const limit = Number(partner.invoice_limit ?? 0);
      if (used >= limit) throw new Error('quota');
      const sequence = used + 1; const invoiceNumber = `${partner.invoice_prefix}.${date.replaceAll('-', '')}.${String(sequence).padStart(4, '0')}`;
      transaction.create(adminDb.collection('invoices').doc(invoiceId), {
        id:invoiceId, partner_id:partnerId, invoice_number:invoiceNumber, invoice_date:date, customer_name:customer.name!.trim(), tax_code:(customer.tax ?? '').trim().slice(0, 50), phone:(customer.phone ?? '').trim().slice(0, 50), address:(customer.address ?? '').trim().slice(0, 500),
        items, subtotal, discount_type:body.discountType ?? 'VND', discount_value:discountValue, discount_amount:discountAmount, total, exported:true, exported_at:now,
        issuer_name:partner.display_name, issuer_logo:partner.logo_url ?? null, issuer_tagline:partner.tagline ?? null, issuer_phone:partner.phone ?? null, issuer_email:partner.email ?? null,
        issuer_address:partner.address ?? null, issuer_tax_code:partner.tax_code ?? null, signer_name:partner.signer_name ?? null, signature_url:partner.signature_url ?? null,
        bank_name:partner.bank_name ?? null, bank_account:partner.bank_account ?? null, bank_account_name:partner.bank_account_name ?? null, qr_url:partner.qr_url ?? null, created_at:now, updated_at:now,
      });
      transaction.update(reference, { invoice_used:sequence, updated_at:now });
      return { invoiceNumber, remaining:limit - sequence };
    });
    return Response.json({ invoice:{ id:invoiceId, invoiceNumber:result.invoiceNumber, invoiceDate:date, total, exportedAt:now }, remaining:result.remaining });
  } catch (error) {
    const reason = error instanceof Error ? error.message : '';
    if (reason === 'forbidden') return Response.json({ error:'Bạn không có quyền truy cập dữ liệu này.' }, { status:403 });
    if (reason === 'quota') return Response.json({ error:'Bạn đã sử dụng hết số lượt xuất hóa đơn. Vui lòng liên hệ quản trị viên.' }, { status:403 });
    if (reason === 'missing' || reason === 'inactive') return Response.json({ error:'Đối tác không tồn tại hoặc đã bị khóa.' }, { status:404 });
    return Response.json({ error:'Không thể xuất hóa đơn. Vui lòng thử lại.' }, { status:409 });
  }
}
