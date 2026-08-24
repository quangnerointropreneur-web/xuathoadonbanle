'use client';

import { collection, deleteDoc, doc, getDoc, getDocs, limit, query, runTransaction, setDoc, updateDoc, where, writeBatch } from 'firebase/firestore';
import { auth, createManagedAccount, db } from './firebase-client';
import { normalizeLoginId, validLoginId, validPassword } from './account';

export type Partner = {
  id:string; user_id:string; username:string; display_name:string; invoice_prefix:string; tagline?:string; phone?:string; email?:string;
  logo_url?:string; address?:string; tax_code?:string; signer_name?:string; signature_url?:string; bank_name?:string; bank_account?:string; bank_account_name?:string; qr_url?:string;
  invoice_limit:number; invoice_used:number; active:boolean;
};
export type Invoice = { id:string; invoice_number:string; invoice_date:string; customer_name:string; phone?:string; total:number; exported:boolean };
export type Dashboard = { role:'ADMIN'|'PARTNER'; partners:Partner[]; invoices:Invoice[] };
export type PartnerForm = { displayName:string; username:string; password:string; email:string; prefix:string; invoiceLimit:number };
export type BrandingForm = { displayName:string; prefix:string; logoUrl:string; phone:string; email:string; address:string; taxCode:string; signerName:string; signatureUrl:string; bankName:string; bankAccount:string; bankAccountName:string; qrUrl:string };

const now = () => new Date().toISOString();
const clean = (value:string, max=500) => value.trim().slice(0, max) || null;

async function requireUser() {
  const user = auth.currentUser;
  if (!user) throw new Error('Bạn cần đăng nhập.');
  const snapshot = await getDoc(doc(db, 'users', user.uid));
  if (!snapshot.exists() || snapshot.data().active !== true) throw new Error('Tài khoản đã bị khóa hoặc không còn quyền truy cập.');
  return { uid:user.uid, ...snapshot.data() } as { uid:string; role:'ADMIN'|'PARTNER'; partnerId?:string; active:boolean };
}

async function assetUrl(partnerId:string, type:'logo'|'signature'|'qr') {
  const snapshot = await getDoc(doc(db, 'partnerAssets', `${partnerId}_${type}`));
  return snapshot.exists() ? String(snapshot.data().dataUrl ?? '') : '';
}

export async function loadDashboard():Promise<Dashboard> {
  const profile = await requireUser();
  const partnerDocuments = profile.role === 'ADMIN'
    ? (await getDocs(collection(db, 'partners'))).docs
    : profile.partnerId
      ? [await getDoc(doc(db, 'partners', profile.partnerId))]
      : [];
  const partners = await Promise.all(partnerDocuments.filter((item) => item.exists()).map(async (item) => {
    const partner = { id:item.id, ...item.data() } as Partner;
    const [logo, signature, qrCode] = await Promise.all([assetUrl(item.id, 'logo'), assetUrl(item.id, 'signature'), assetUrl(item.id, 'qr')]);
    return { ...partner, logo_url:logo || undefined, signature_url:signature || undefined, qr_url:qrCode || undefined };
  }));
  if (profile.role === 'PARTNER' && !partners.length) throw new Error('Tài khoản chưa được liên kết với cấu hình đối tác. Vui lòng liên hệ Admin.');
  partners.sort((a,b) => String((b as Partner & { created_at?:string }).created_at ?? '').localeCompare(String((a as Partner & { created_at?:string }).created_at ?? '')));
  const partnerId = partners[0]?.id;
  const invoices = partnerId
    ? (await getDocs(query(collection(db, 'invoices'), where('partner_id', '==', partnerId), limit(100)))).docs.map((item) => ({ id:item.id, ...item.data() } as Invoice))
    : [];
  invoices.sort((a,b) => String((b as Invoice & { created_at?:string }).created_at ?? '').localeCompare(String((a as Invoice & { created_at?:string }).created_at ?? '')));
  return { role:profile.role, partners, invoices };
}

export async function createPartner(form:PartnerForm) {
  const username = normalizeLoginId(form.username); const displayName = form.displayName.trim();
  const prefix = form.prefix.trim().toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0,10); const invoiceLimit = Math.max(0, Math.trunc(form.invoiceLimit));
  if (!displayName || !prefix) throw new Error('Vui lòng nhập tên hiển thị và prefix hợp lệ.');
  if (!validLoginId(username)) throw new Error('ID gồm 4–32 ký tự: chữ, số, dấu chấm, gạch ngang hoặc gạch dưới.');
  if (!validPassword(form.password)) throw new Error('Mật khẩu cần từ 10 đến 128 ký tự.');
  if ((await getDoc(doc(db, 'loginIndex', username))).exists()) throw new Error('ID đăng nhập đã được sử dụng.');
  const account = await createManagedAccount(form.password); const partnerId = crypto.randomUUID(); const stamp = now(); const batch = writeBatch(db);
  batch.set(doc(db, 'users', account.uid), { username, role:'PARTNER', active:true, partnerId, createdAt:stamp });
  batch.set(doc(db, 'loginIndex', username), { authEmail:account.authEmail, uid:account.uid, updatedAt:stamp });
  batch.set(doc(db, 'partners', partnerId), {
    id:partnerId, user_id:account.uid, username, display_name:displayName.slice(0,120), invoice_prefix:prefix, tagline:null, logo_url:null,
    phone:null, email:clean(form.email,120), address:null, tax_code:null, signer_name:null, signature_url:null, bank_name:null, bank_account:null,
    bank_account_name:null, qr_url:null, invoice_limit:invoiceLimit, invoice_used:0, active:true, created_at:stamp, updated_at:stamp,
  });
  if (invoiceLimit > 0) batch.set(doc(collection(db, 'quotaLogs')), { partner_id:partnerId, amount:invoiceLimit, old_limit:0, new_limit:invoiceLimit, note:'Quota khởi tạo', created_by:auth.currentUser?.uid, created_at:stamp });
  await batch.commit();
}

export async function addQuota(partnerId:string, amount:number) {
  const profile = await requireUser(); const stamp = now();
  await runTransaction(db, async (transaction) => {
    const ref = doc(db, 'partners', partnerId); const snapshot = await transaction.get(ref);
    if (!snapshot.exists()) throw new Error('Không tìm thấy đối tác.');
    const oldLimit = Number(snapshot.data().invoice_limit ?? 0);
    transaction.update(ref, { invoice_limit:oldLimit + amount, updated_at:stamp });
    transaction.set(doc(collection(db, 'quotaLogs')), { partner_id:partnerId, amount, old_limit:oldLimit, new_limit:oldLimit + amount, note:`Admin +${amount} invoices`, created_by:profile.uid, created_at:stamp });
  });
}

export async function togglePartner(partner:Partner) {
  const batch = writeBatch(db); const active = !partner.active;
  batch.update(doc(db, 'partners', partner.id), { active, updated_at:now() }); batch.update(doc(db, 'users', partner.user_id), { active }); await batch.commit();
}

export async function saveBranding(partnerId:string, form:BrandingForm, canEditBrand:boolean) {
  const contactAndPayment = {
    phone:clean(form.phone,50), email:clean(form.email,120), address:clean(form.address),
    tax_code:clean(form.taxCode,50), signer_name:clean(form.signerName,120), bank_name:clean(form.bankName,120), bank_account:clean(form.bankAccount,80),
    bank_account_name:clean(form.bankAccountName,120), updated_at:now(),
  };
  if (!canEditBrand) { await updateDoc(doc(db, 'partners', partnerId), contactAndPayment); return; }
  const displayName = form.displayName.trim(); const prefix = form.prefix.trim().toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0,10);
  if (!displayName || !prefix) throw new Error('Tên hiển thị hoặc prefix không hợp lệ.');
  await updateDoc(doc(db, 'partners', partnerId), { ...contactAndPayment, display_name:displayName.slice(0,120), invoice_prefix:prefix });
}

export async function uploadAsset(partnerId:string, type:'logo'|'signature'|'qr', file:File) {
  if (!['image/png','image/jpeg','image/webp'].includes(file.type)) throw new Error('Chỉ hỗ trợ ảnh PNG, JPG hoặc WebP.');
  if (file.size > 600_000) throw new Error('Ảnh cần nhỏ hơn 600 KB để lưu trên gói Firebase miễn phí.');
  const dataUrl = await new Promise<string>((resolve,reject) => { const reader = new FileReader(); reader.onload = () => resolve(String(reader.result)); reader.onerror = () => reject(new Error('Không thể đọc ảnh.')); reader.readAsDataURL(file); });
  await setDoc(doc(db, 'partnerAssets', `${partnerId}_${type}`), { partnerId, type, contentType:file.type, dataUrl, updatedAt:now() }); return dataUrl;
}

export async function deleteAsset(partnerId:string, type:'logo'|'signature'|'qr') {
  await deleteDoc(doc(db, 'partnerAssets', `${partnerId}_${type}`));
}

export async function resetPartnerPassword(partner:Partner, password:string) {
  if (!validPassword(password)) throw new Error('Mật khẩu cần từ 10 đến 128 ký tự.');
  const account = await createManagedAccount(password); const batch = writeBatch(db);
  batch.update(doc(db, 'users', partner.user_id), { active:false, replacedAt:now() });
  batch.set(doc(db, 'users', account.uid), { username:partner.username, role:'PARTNER', active:true, partnerId:partner.id, createdAt:now() });
  batch.update(doc(db, 'loginIndex', partner.username), { authEmail:account.authEmail, uid:account.uid, updatedAt:now() });
  batch.update(doc(db, 'partners', partner.id), { user_id:account.uid, active:true, updated_at:now() }); await batch.commit();
}

export async function saveInvoice(input:{ partner:Partner; invoiceDate:string; customer:{name:string;tax:string;phone:string;address:string}; items:{name:string;quantity:number;unitPrice:number}[]; discountType:'VND'|'%'; discountValue:number }) {
  const customerName = input.customer.name.trim();
  const items = input.items.filter((item) => item.name.trim() && item.quantity > 0 && item.unitPrice >= 0).map((item) => ({ name:item.name.trim().slice(0,200), quantity:item.quantity, unitPrice:item.unitPrice, total:item.quantity * item.unitPrice }));
  if (!customerName) throw new Error('Vui lòng nhập tên khách hàng.'); if (!items.length) throw new Error('Hóa đơn cần ít nhất một sản phẩm hợp lệ.');
  const subtotal = items.reduce((sum,item) => sum + item.total, 0); const discountAmount = Math.min(subtotal, input.discountType === '%' ? subtotal * input.discountValue / 100 : input.discountValue); const total = subtotal - discountAmount;
  const invoiceId = crypto.randomUUID(); const stamp = now();
  return runTransaction(db, async (transaction) => {
    const partnerRef = doc(db, 'partners', input.partner.id); const snapshot = await transaction.get(partnerRef);
    if (!snapshot.exists() || snapshot.data().active !== true) throw new Error('Tài khoản đối tác đã bị khóa.');
    const used = Number(snapshot.data().invoice_used ?? 0); const quota = Number(snapshot.data().invoice_limit ?? 0); if (used >= quota) throw new Error('Bạn đã sử dụng hết số lượt xuất hóa đơn.');
    const sequence = used + 1; const invoiceNumber = `${snapshot.data().invoice_prefix}.${input.invoiceDate.replaceAll('-', '')}.${String(sequence).padStart(4,'0')}`;
    transaction.set(doc(db, 'invoices', invoiceId), {
      id:invoiceId, partner_id:input.partner.id, invoice_number:invoiceNumber, invoice_date:input.invoiceDate, customer_name:customerName.slice(0,200), tax_code:clean(input.customer.tax,50), phone:clean(input.customer.phone,50), address:clean(input.customer.address),
      items, subtotal, discount_type:input.discountType, discount_value:input.discountValue, discount_amount:discountAmount, total, exported:true, exported_at:stamp,
      issuer_name:snapshot.data().display_name, issuer_address:snapshot.data().address ?? null, issuer_tax_code:snapshot.data().tax_code ?? null, issuer_phone:snapshot.data().phone ?? null, issuer_email:snapshot.data().email ?? null,
      signer_name:snapshot.data().signer_name ?? null, bank_name:snapshot.data().bank_name ?? null, bank_account:snapshot.data().bank_account ?? null, bank_account_name:snapshot.data().bank_account_name ?? null, created_at:stamp, updated_at:stamp,
    });
    transaction.update(partnerRef, { invoice_used:sequence, updated_at:stamp }); return { invoiceNumber, total };
  });
}
