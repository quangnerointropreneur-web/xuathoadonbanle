'use client';

import { useEffect, useState } from 'react';
import { signInWithCustomToken, signInWithEmailAndPassword, signOut } from 'firebase/auth';
import InvoiceApp from './invoice-app';
import { firebaseAuth } from '@/lib/firebase-client';
import { accountEmail } from '@/lib/account';

type Mode = 'loading' | 'setup' | 'login' | 'app';

export default function AuthShell() {
  const [mode, setMode] = useState<Mode>('loading');
  const [loginId, setLoginId] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [setupKey, setSetupKey] = useState('');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    void fetch('/api/auth/status', { cache:'no-store' }).then((response) => response.json()).then((data:{ authenticated?:boolean; setupRequired?:boolean }) => {
      setMode(data.setupRequired ? 'setup' : data.authenticated ? 'app' : 'login');
    }).catch(() => { setMessage('Không thể kết nối hệ thống đăng nhập.'); setMode('login'); });
  }, []);

  const submit = async (event:React.FormEvent) => {
    event.preventDefault(); setMessage('');
    if (mode === 'setup' && password !== confirmPassword) { setMessage('Mật khẩu nhập lại chưa khớp.'); return; }
    setBusy(true);
    try {
      let credential;
      if (mode === 'setup') {
        const setupResponse = await fetch('/api/auth/setup', { method:'POST', headers:{ 'Content-Type':'application/json' }, body:JSON.stringify({ loginId, password, setupKey }) });
        const setupData = await setupResponse.json() as { error?:string; customToken?:string };
        if (!setupResponse.ok || !setupData.customToken) throw new Error(setupData.error ?? 'Không thể khởi tạo Admin.');
        credential = await signInWithCustomToken(firebaseAuth, setupData.customToken);
      } else {
        credential = await signInWithEmailAndPassword(firebaseAuth, accountEmail(loginId), password);
      }
      const idToken = await credential.user.getIdToken();
      const response = await fetch('/api/auth/login', { method:'POST', headers:{ 'Content-Type':'application/json' }, body:JSON.stringify({ idToken }) });
      const data = await response.json() as { error?:string };
      if (!response.ok) throw new Error(data.error ?? 'Không thể đăng nhập.');
      await signOut(firebaseAuth);
      setMode('app');
    } catch (error) { setMessage(error instanceof Error && !error.message.includes('Firebase:') ? error.message : 'ID đăng nhập hoặc mật khẩu không đúng.'); }
    setBusy(false);
  };

  if (mode === 'loading') return <main className="auth-loading"><div className="auth-logo">N</div><span>Đang mở hệ thống...</span></main>;
  if (mode === 'app') return <InvoiceApp />;

  return <main className="auth-page">
    <section className="auth-brand"><div className="auth-brand-mark">N</div><div><span>HỆ THỐNG HÓA ĐƠN BÁN LẺ</span><h1>Tạo hóa đơn chỉn chu,<br />quản lý thật nhẹ nhàng.</h1><p>Mỗi tài khoản có không gian dữ liệu và hạn mức xuất hóa đơn riêng.</p></div><small>Quản lý thương hiệu · Đối tác · Hạn mức</small></section>
    <section className="auth-panel"><form className="auth-card" onSubmit={(event) => void submit(event)}>
      <span className="eyebrow">{mode === 'setup' ? 'Thiết lập lần đầu' : 'Khu vực bảo mật'}</span>
      <h2>{mode === 'setup' ? 'Khởi tạo tài khoản Admin' : 'Đăng nhập'}</h2>
      <p>{mode === 'setup' ? 'Tự đặt ID và mật khẩu quản trị đầu tiên. Sau bước này chỉ Admin mới tạo được tài khoản khách.' : 'Nhập ID và mật khẩu do Admin đã cấp.'}</p>
      {message && <div className="auth-message">{message}</div>}
      <label><span>ID đăng nhập</span><input autoFocus autoComplete="username" value={loginId} onChange={(event) => setLoginId(event.target.value)} placeholder={mode === 'setup' ? 'Ví dụ: nero.admin' : 'Nhập ID đăng nhập'} required minLength={4} maxLength={32} /></label>
      <label><span>Mật khẩu</span><input type="password" autoComplete={mode === 'setup' ? 'new-password' : 'current-password'} value={password} onChange={(event) => setPassword(event.target.value)} placeholder="Tối thiểu 10 ký tự" required minLength={10} maxLength={128} /></label>
      {mode === 'setup' && <label><span>Nhập lại mật khẩu</span><input type="password" autoComplete="new-password" value={confirmPassword} onChange={(event) => setConfirmPassword(event.target.value)} placeholder="Nhập lại mật khẩu" required minLength={10} maxLength={128} /></label>}
      {mode === 'setup' && <label><span>Mã khởi tạo</span><input type="password" autoComplete="off" value={setupKey} onChange={(event) => setSetupKey(event.target.value)} placeholder="Mã triển khai được cấp riêng" /></label>}
      <button disabled={busy} type="submit">{busy ? 'Đang xử lý...' : mode === 'setup' ? 'Tạo Admin và vào hệ thống' : 'Đăng nhập'} <span>→</span></button>
      <small>Mật khẩu được mã hóa; hệ thống không lưu mật khẩu dạng chữ thường.</small>
    </form></section>
  </main>;
}
