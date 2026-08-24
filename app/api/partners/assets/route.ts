import { adminBucket, adminDb } from '@/lib/firebase-admin';
import { validRecordId } from '@/lib/account';
import { currentIdentity, sameOrigin } from '../../_auth';

export const runtime = 'nodejs';

export async function POST(request:Request) {
  if (!sameOrigin(request)) return Response.json({ error:'Yêu cầu không hợp lệ.' }, { status:403 });
  const identity = await currentIdentity(request);
  if (identity?.role !== 'ADMIN') return Response.json({ error:'Chỉ quản trị viên được tải ảnh cấu hình hóa đơn.' }, { status:403 });
  const form = await request.formData(); const partnerId = String(form.get('partnerId') ?? ''); const type = String(form.get('type') ?? ''); const file = form.get('file');
  if (!validRecordId(partnerId) || !['logo','signature','qr'].includes(type) || !(file instanceof File)) return Response.json({ error:'Tệp tải lên không hợp lệ.' }, { status:400 });
  if (!(await adminDb.collection('partners').doc(partnerId).get()).exists) return Response.json({ error:'Không tìm thấy đối tác.' }, { status:404 });
  if (!['image/png','image/jpeg','image/webp'].includes(file.type)) return Response.json({ error:'Chỉ hỗ trợ ảnh PNG, JPG hoặc WebP.' }, { status:400 });
  if (file.size === 0 || file.size > 5 * 1024 * 1024) return Response.json({ error:'Ảnh phải có dung lượng từ 1 byte đến 5 MB.' }, { status:400 });
  const bytes = Buffer.from(await file.arrayBuffer());
  if (!matchesImageSignature(bytes, file.type)) return Response.json({ error:'Nội dung tệp không đúng định dạng ảnh đã chọn.' }, { status:400 });
  const extension = file.type === 'image/png' ? 'png' : file.type === 'image/webp' ? 'webp' : 'jpg';
  const path = `partner-assets/${partnerId}/${type}-${crypto.randomUUID()}.${extension}`; const downloadToken = crypto.randomUUID();
  await adminBucket.file(path).save(bytes, {
    resumable:false, contentType:file.type, metadata:{ cacheControl:'public, max-age=31536000, immutable', metadata:{ firebaseStorageDownloadTokens:downloadToken } },
  });
  const url = `https://firebasestorage.googleapis.com/v0/b/${encodeURIComponent(adminBucket.name)}/o/${encodeURIComponent(path)}?alt=media&token=${downloadToken}`;
  return Response.json({ url });
}

function matchesImageSignature(bytes:Buffer, mime:string) {
  if (mime === 'image/png') return bytes.length >= 8 && bytes.subarray(0, 8).equals(Buffer.from([0x89,0x50,0x4e,0x47,0x0d,0x0a,0x1a,0x0a]));
  if (mime === 'image/jpeg') return bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
  return bytes.length >= 12 && bytes.toString('ascii', 0, 4) === 'RIFF' && bytes.toString('ascii', 8, 12) === 'WEBP';
}
