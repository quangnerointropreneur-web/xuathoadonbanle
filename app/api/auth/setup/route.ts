import { adminAuth, adminDb } from '@/lib/firebase-admin';
import { accountEmail, normalizeLoginId, validLoginId, validPassword } from '@/lib/account';
import { sameOrigin } from '../../_auth';

export async function POST(request:Request) {
  if (!sameOrigin(request)) return Response.json({ error:'Yêu cầu không hợp lệ.' }, { status:403 });
  const body = await request.json() as { loginId?:string; password?:string; setupKey?:string };
  const loginId = normalizeLoginId(body.loginId ?? ''); const password = body.password ?? '';
  const expectedSetupKey = process.env.ADMIN_SETUP_KEY;
  if (process.env.NODE_ENV === 'production' && !expectedSetupKey) return Response.json({ error:'Hệ thống chưa được cấu hình mã khởi tạo Admin.' }, { status:503 });
  if (expectedSetupKey && body.setupKey !== expectedSetupKey) return Response.json({ error:'Mã khởi tạo không đúng.' }, { status:403 });
  if (!validLoginId(loginId)) return Response.json({ error:'ID gồm 4–32 ký tự: chữ, số, dấu chấm, gạch ngang hoặc gạch dưới.' }, { status:400 });
  if (!validPassword(password)) return Response.json({ error:'Mật khẩu cần từ 10 đến 128 ký tự.' }, { status:400 });
  if ((await adminDb.collection('system').doc('setup').get()).exists) return Response.json({ error:'Tài khoản Admin đã được khởi tạo.' }, { status:409 });

  const authUser = await adminAuth.createUser({ email:accountEmail(loginId), password, displayName:'Quản trị viên', disabled:false });
  const now = new Date().toISOString(); const partnerId = crypto.randomUUID();
  try {
    await adminAuth.setCustomUserClaims(authUser.uid, { role:'ADMIN' });
    await adminDb.runTransaction(async (transaction) => {
      const setupRef = adminDb.collection('system').doc('setup');
      if ((await transaction.get(setupRef)).exists) throw new Error('already-setup');
      transaction.create(setupRef, { initializedAt:now, adminUserId:authUser.uid });
      transaction.create(adminDb.collection('users').doc(authUser.uid), { username:loginId, role:'ADMIN', active:true, createdAt:now, lastLoginAt:null });
      transaction.create(adminDb.collection('partners').doc(partnerId), {
        id:partnerId, user_id:null, username:'demo.partner', display_name:'CỬA HÀNG MẪU MINH AN', invoice_prefix:'DEMO', tagline:null,
        logo_url:null, phone:'0900 000 000', email:'hello@example.com', address:'123 Đường Mẫu, Hà Nội, Việt Nam', tax_code:null,
        signer_name:'Nguyễn Văn A', signature_url:null, bank_name:'NGÂN HÀNG MẪU', bank_account:'0000 000 000', bank_account_name:'NGUYEN VAN A', qr_url:null,
        invoice_limit:100, invoice_used:0, active:true, created_at:now, updated_at:now,
      });
    });
  } catch (error) {
    await adminAuth.deleteUser(authUser.uid).catch(() => undefined);
    return Response.json({ error:String(error).includes('already-setup') ? 'Tài khoản Admin đã được khởi tạo.' : 'Không thể khởi tạo Admin.' }, { status:409 });
  }
  return Response.json({ customToken:await adminAuth.createCustomToken(authUser.uid) }, { status:201, headers:{ 'Cache-Control':'no-store' } });
}
