import { adminAuth, adminDb } from '@/lib/firebase-admin';
import { accountEmail, normalizeLoginId, validLoginId, validPassword, validRecordId } from '@/lib/account';
import { currentIdentity, sameOrigin } from '../_auth';

async function requireAdmin(request:Request) { const identity = await currentIdentity(request); return identity?.role === 'ADMIN' ? identity : null; }

export async function POST(request:Request) {
  if (!sameOrigin(request)) return Response.json({ error:'Yêu cầu không hợp lệ.' }, { status:403 });
  const admin = await requireAdmin(request);
  if (!admin) return Response.json({ error:'Chỉ quản trị viên được tạo đối tác.' }, { status:403 });
  const body = await request.json() as { username?:string; password?:string; email?:string; displayName?:string; prefix?:string; invoiceLimit?:number };
  const username = normalizeLoginId(body.username ?? ''); const password = body.password ?? ''; const displayName = body.displayName?.trim();
  const email = body.email?.trim().toLowerCase() || null; const prefix = body.prefix?.trim().toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 10);
  const invoiceLimit = Math.max(0, Math.trunc(Number(body.invoiceLimit ?? 0)));
  if (!displayName || displayName.length > 120 || !prefix) return Response.json({ error:'Vui lòng nhập tên hiển thị hợp lệ, ID đăng nhập và prefix.' }, { status:400 });
  if (!Number.isSafeInteger(invoiceLimit) || invoiceLimit > 1_000_000) return Response.json({ error:'Quota ban đầu không hợp lệ.' }, { status:400 });
  if (!validLoginId(username)) return Response.json({ error:'ID gồm 4–32 ký tự: chữ, số, dấu chấm, gạch ngang hoặc gạch dưới.' }, { status:400 });
  if (!validPassword(password)) return Response.json({ error:'Mật khẩu cần từ 10 đến 128 ký tự.' }, { status:400 });
  if (!(await adminDb.collection('users').where('username', '==', username).limit(1).get()).empty) return Response.json({ error:'ID đăng nhập đã được sử dụng.' }, { status:409 });

  let authUser;
  try { authUser = await adminAuth.createUser({ email:accountEmail(username), password, displayName, disabled:false }); }
  catch { return Response.json({ error:'ID đăng nhập đã được sử dụng hoặc mật khẩu không hợp lệ.' }, { status:409 }); }
  const now = new Date().toISOString(); const partnerId = crypto.randomUUID();
  try {
    await adminAuth.setCustomUserClaims(authUser.uid, { role:'PARTNER', partnerId });
    const batch = adminDb.batch();
    batch.create(adminDb.collection('users').doc(authUser.uid), { username, role:'PARTNER', active:true, partnerId, createdAt:now, lastLoginAt:null });
    batch.create(adminDb.collection('partners').doc(partnerId), {
      id:partnerId, user_id:authUser.uid, username, display_name:displayName, invoice_prefix:prefix, tagline:null, logo_url:null,
      phone:null, email, address:null, tax_code:null, signer_name:null, signature_url:null, bank_name:null, bank_account:null, bank_account_name:null, qr_url:null,
      invoice_limit:invoiceLimit, invoice_used:0, active:true, created_at:now, updated_at:now,
    });
    if (invoiceLimit > 0) batch.create(adminDb.collection('quotaLogs').doc(), { partner_id:partnerId, amount:invoiceLimit, old_limit:0, new_limit:invoiceLimit, note:'Quota khởi tạo', created_by:admin.id, created_at:now });
    await batch.commit();
  } catch {
    await adminAuth.deleteUser(authUser.uid).catch(() => undefined);
    return Response.json({ error:'Không thể tạo tài khoản đối tác.' }, { status:500 });
  }
  return Response.json({ partnerId }, { status:201 });
}

export async function PATCH(request:Request) {
  if (!sameOrigin(request)) return Response.json({ error:'Yêu cầu không hợp lệ.' }, { status:403 });
  const admin = await requireAdmin(request);
  if (!admin) return Response.json({ error:'Chỉ quản trị viên được chỉnh tài khoản và cấu hình hóa đơn.' }, { status:403 });
  const body = await request.json() as {
    partnerId?:string; active?:boolean; password?:string; branding?: { displayName?:string; prefix?:string; tagline?:string; logoUrl?:string; phone?:string; email?:string;
      address?:string; taxCode?:string; signerName?:string; signatureUrl?:string; bankName?:string; bankAccount?:string; bankAccountName?:string; qrUrl?:string };
  };
  if (!body.partnerId || !validRecordId(body.partnerId)) return Response.json({ error:'Thông tin đối tác không hợp lệ.' }, { status:400 });
  const reference = adminDb.collection('partners').doc(body.partnerId); const snapshot = await reference.get();
  if (!snapshot.exists) return Response.json({ error:'Không tìm thấy đối tác.' }, { status:404 });
  const partner = snapshot.data() as { user_id?:string|null; username:string; email?:string|null };
  const now = new Date().toISOString();

  if (body.password !== undefined) {
    if (!validPassword(body.password)) return Response.json({ error:'Mật khẩu cần từ 10 đến 128 ký tự.' }, { status:400 });
    let userId = partner.user_id ?? null;
    if (!userId) {
      const authUser = await adminAuth.createUser({ email:accountEmail(partner.username), password:body.password, displayName:partner.username });
      userId = authUser.uid; await adminAuth.setCustomUserClaims(userId, { role:'PARTNER', partnerId:body.partnerId });
      const batch = adminDb.batch();
      batch.create(adminDb.collection('users').doc(userId), { username:partner.username, role:'PARTNER', active:true, partnerId:body.partnerId, createdAt:now, lastLoginAt:null });
      batch.update(reference, { user_id:userId, updated_at:now }); await batch.commit();
    } else {
      await adminAuth.updateUser(userId, { password:body.password }); await adminAuth.revokeRefreshTokens(userId);
    }
    return Response.json({ saved:true });
  }

  if (body.branding) {
    const branding = body.branding; const displayName = branding.displayName?.trim();
    const prefix = branding.prefix?.trim().toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 10);
    if (!displayName || displayName.length > 120 || !prefix) return Response.json({ error:'Tên hiển thị hoặc prefix không hợp lệ.' }, { status:400 });
    await reference.update({
      display_name:displayName, invoice_prefix:prefix, tagline:clean(branding.tagline), logo_url:clean(branding.logoUrl), phone:clean(branding.phone),
      email:clean(branding.email), address:clean(branding.address), tax_code:clean(branding.taxCode), signer_name:clean(branding.signerName),
      signature_url:clean(branding.signatureUrl), bank_name:clean(branding.bankName), bank_account:clean(branding.bankAccount),
      bank_account_name:clean(branding.bankAccountName), qr_url:clean(branding.qrUrl), updated_at:now,
    });
    return Response.json({ saved:true });
  }

  if (typeof body.active === 'boolean') {
    await reference.update({ active:body.active, updated_at:now });
    if (partner.user_id) {
      await Promise.all([adminAuth.updateUser(partner.user_id, { disabled:!body.active }), adminDb.collection('users').doc(partner.user_id).update({ active:body.active })]);
      if (!body.active) await adminAuth.revokeRefreshTokens(partner.user_id);
    }
    return Response.json({ saved:true, active:body.active });
  }
  return Response.json({ error:'Dữ liệu cập nhật không hợp lệ.' }, { status:400 });
}

function clean(value?:string) { const text = value?.trim().slice(0, 500); return text || null; }
