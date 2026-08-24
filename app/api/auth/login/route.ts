import { createSession, sameOrigin } from '../../_auth';

export async function POST(request:Request) {
  if (!sameOrigin(request)) return Response.json({ error:'Yêu cầu không hợp lệ.' }, { status:403 });
  const body = await request.json() as { idToken?:string };
  if (!body.idToken) return Response.json({ error:'Phiên đăng nhập không hợp lệ.' }, { status:401 });
  try {
    return Response.json({ success:true }, { headers:{ 'Set-Cookie':await createSession(body.idToken, request), 'Cache-Control':'no-store' } });
  } catch { return Response.json({ error:'Tài khoản không hợp lệ hoặc đã bị khóa.' }, { status:401 }); }
}
