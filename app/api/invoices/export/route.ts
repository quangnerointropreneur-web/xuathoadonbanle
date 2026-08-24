import { env } from 'cloudflare:workers';
import { ensureDatabase } from '@/db/setup';
import { currentIdentity } from '../../_auth';

type ExportBody = {
  partnerId?: string; invoiceDate?: string; customer?: { name?: string; tax?: string; phone?: string; address?: string };
  items?: { name?: string; quantity?: number; unitPrice?: number }[]; discountType?: 'VND' | '%'; discountValue?: number;
};

export async function POST(request: Request) {
  const identity = await currentIdentity(request);
  if (!identity) return Response.json({ error: 'Bạn cần đăng nhập.' }, { status: 401 });
  await ensureDatabase();
  const db = env.DB;
  const user = await db.prepare('SELECT id,role,active FROM users WHERE id=?').bind(identity.id).first<{ id:string; role:string; active:number }>();
  if (!user?.active) return Response.json({ error: 'Tài khoản không hoạt động.' }, { status: 403 });

  const body = await request.json() as ExportBody;
  const partnerId = String(body.partnerId ?? '');
  const partner = await db.prepare('SELECT * FROM partners WHERE id=?').bind(partnerId).first<Record<string, unknown>>();
  if (!partner || !partner.active) return Response.json({ error: 'Đối tác không tồn tại hoặc đã bị khóa.' }, { status: 404 });
  if (user.role !== 'ADMIN' && partner.user_id !== user.id) return Response.json({ error: 'Bạn không có quyền truy cập dữ liệu này.' }, { status: 403 });
  if (Number(partner.invoice_used) >= Number(partner.invoice_limit)) return Response.json({ error: 'Bạn đã sử dụng hết số lượt xuất hóa đơn. Vui lòng liên hệ quản trị viên để được cấp thêm.' }, { status: 403 });

  const customer = body.customer ?? {};
  const items = (body.items ?? []).filter((item) => item.name?.trim() && Number(item.quantity) > 0 && Number(item.unitPrice) >= 0);
  if (!customer.name?.trim()) return Response.json({ error: 'Vui lòng nhập tên khách hàng.' }, { status: 400 });
  if (!items.length) return Response.json({ error: 'Hóa đơn cần ít nhất một sản phẩm hợp lệ.' }, { status: 400 });

  const subtotal = items.reduce((sum, item) => sum + Number(item.quantity) * Number(item.unitPrice), 0);
  const discountValue = Math.max(0, Number(body.discountValue ?? 0));
  const discountAmount = Math.min(subtotal, body.discountType === '%' ? subtotal * discountValue / 100 : discountValue);
  const total = subtotal - discountAmount;
  const now = new Date().toISOString();
  const date = body.invoiceDate || now.slice(0, 10);
  const compactDate = date.replaceAll('-', '');
  const sequence = Number(partner.invoice_used) + 1;
  const invoiceNumber = `${partner.invoice_prefix}.${compactDate}.${String(sequence).padStart(4, '0')}`;
  const invoiceId = crypto.randomUUID();

  const insertInvoice = db.prepare(`INSERT INTO invoices (id,partner_id,invoice_number,invoice_date,customer_name,tax_code,phone,address,subtotal,discount_type,discount_value,discount_amount,total,exported,exported_at,issuer_name,issuer_logo,issuer_tagline,issuer_phone,issuer_email,issuer_address,issuer_tax_code,signer_name,signature_url,bank_name,bank_account,bank_account_name,qr_url,created_at,updated_at)
    SELECT ?,id,${Array(11).fill('?').join(',')},1,${Array(16).fill('?').join(',')} FROM partners WHERE id=? AND active=1 AND invoice_used<invoice_limit`).bind(
      invoiceId, invoiceNumber, date, customer.name.trim(), customer.tax ?? '', customer.phone ?? '', customer.address ?? '', subtotal,
      body.discountType ?? 'VND', discountValue, discountAmount, total, now, partner.display_name, partner.logo_url, partner.tagline, partner.phone, partner.email, partner.address, partner.tax_code,
      partner.signer_name, partner.signature_url, partner.bank_name, partner.bank_account, partner.bank_account_name, partner.qr_url, now, now, partnerId,
    );
  const itemStatements = items.map((item) => db.prepare('INSERT INTO invoice_items (id,invoice_id,name,quantity,unit_price,total) VALUES (?,?,?,?,?,?)').bind(
    crypto.randomUUID(), invoiceId, item.name!.trim(), Number(item.quantity), Number(item.unitPrice), Number(item.quantity) * Number(item.unitPrice),
  ));
  const increment = db.prepare('UPDATE partners SET invoice_used=invoice_used+1,updated_at=? WHERE id=? AND active=1 AND invoice_used<invoice_limit').bind(now, partnerId);
  try {
    const results = await db.batch([insertInvoice, ...itemStatements, increment]);
    if (Number(results[0].meta.changes ?? 0) !== 1 || Number(results.at(-1)?.meta.changes ?? 0) !== 1) throw new Error('quota');
  } catch {
    return Response.json({ error: 'Không thể xuất hóa đơn: quota vừa hết hoặc số hóa đơn bị trùng. Vui lòng thử lại.' }, { status: 409 });
  }
  return Response.json({ invoice: { id: invoiceId, invoiceNumber, invoiceDate: date, total, exportedAt: now }, remaining: Number(partner.invoice_limit) - sequence });
}
