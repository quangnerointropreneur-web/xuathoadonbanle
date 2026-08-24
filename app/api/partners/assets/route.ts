import { env } from 'cloudflare:workers';
import { ensureDatabase } from '@/db/setup';
import { currentIdentity } from '../../_auth';

async function canAccess(request: Request, partnerId: string, adminOnly = false) {
  const identity = await currentIdentity(request);
  if (!identity) return false;
  await ensureDatabase();
  const user = await env.DB.prepare('SELECT id,role,active FROM users WHERE id=?').bind(identity.id).first<{ id:string; role:string; active:number }>();
  if (!user?.active) return false;
  if (user.role === 'ADMIN') return true;
  if (adminOnly) return false;
  const partner = await env.DB.prepare('SELECT id FROM partners WHERE id=? AND user_id=?').bind(partnerId, user.id).first();
  return Boolean(partner);
}

export async function POST(request: Request) {
  const form = await request.formData();
  const partnerId = String(form.get('partnerId') ?? '');
  const type = String(form.get('type') ?? '');
  const file = form.get('file');
  if (!partnerId || !['logo','signature','qr'].includes(type) || !(file instanceof File)) return Response.json({ error:'Tệp tải lên không hợp lệ.' }, { status:400 });
  if (!await canAccess(request, partnerId, true)) return Response.json({ error:'Chỉ quản trị viên được tải ảnh cấu hình hóa đơn.' }, { status:403 });
  if (!['image/png','image/jpeg','image/webp'].includes(file.type)) return Response.json({ error:'Chỉ hỗ trợ ảnh PNG, JPG hoặc WebP.' }, { status:400 });
  if (file.size > 5 * 1024 * 1024) return Response.json({ error:'Ảnh phải nhỏ hơn 5 MB.' }, { status:400 });
  const extension = file.type === 'image/png' ? 'png' : file.type === 'image/webp' ? 'webp' : 'jpg';
  const key = `partner-assets/${partnerId}/${type}-${crypto.randomUUID()}.${extension}`;
  await env.FILES.put(key, file.stream(), { httpMetadata:{ contentType:file.type, cacheControl:'public, max-age=31536000, immutable' } });
  return Response.json({ url:`/api/partners/assets?key=${encodeURIComponent(key)}` });
}

export async function GET(request: Request) {
  const key = new URL(request.url).searchParams.get('key') ?? '';
  const match = /^partner-assets\/([^/]+)\//.exec(key);
  if (!match || !await canAccess(request, match[1])) return new Response('Không có quyền truy cập.', { status:403 });
  const object = await env.FILES.get(key);
  if (!object) return new Response('Không tìm thấy ảnh.', { status:404 });
  const headers = new Headers(); object.writeHttpMetadata(headers); headers.set('etag', object.httpEtag); headers.set('Cache-Control', 'private, max-age=3600');
  return new Response(object.body, { headers });
}
