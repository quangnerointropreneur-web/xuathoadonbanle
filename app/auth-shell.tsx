'use client';

import { useEffect, useState } from 'react';
import InvoiceApp from './invoice-app';

type Mode = 'loading' | 'setup' | 'login' | 'app';

export default function AuthShell() {
  const [mode, setMode] = useState<Mode>('loading');
  const [loginId, setLoginId] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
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
    const response = await fetch(mode === 'setup' ? '/api/auth/setup' : '/api/auth/login', { method:'POST', headers:{ 'Content-Type':'application/json' }, body:JSON.stringify({ loginId, password }) });
    const data = await response.json() as { error?:string };
    if (!response.ok) setMessage(data.error ?? 'Không thể đăng nhập.'); else setMode('app');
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
      <button disabled={busy} type="submit">{busy ? 'Đang xử lý...' : mode === 'setup' ? 'Tạo Admin và vào hệ thống' : 'Đăng nhập'} <span>→</span></button>
      <small>Mật khẩu được mã hóa; hệ thống không lưu mật khẩu dạng chữ thường.</small>
    </form></section>
  </main>;
}
