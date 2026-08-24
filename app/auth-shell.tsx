'use client';

import { createUserWithEmailAndPassword, onAuthStateChanged, signInWithEmailAndPassword, signOut } from 'firebase/auth';
import { doc, getDoc, writeBatch } from 'firebase/firestore';
import { useEffect, useState } from 'react';
import { normalizeLoginId, validLoginId, validPassword } from '@/lib/account';
import { auth, db } from '@/lib/firebase-client';
import InvoiceApp from './invoice-app';

type Mode = 'loading' | 'setup' | 'login' | 'app';

export default function AuthShell() {
  const [mode, setMode] = useState<Mode>('loading');
  const [loginId, setLoginId] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => onAuthStateChanged(auth, async (user) => {
    try {
      const setup = await getDoc(doc(db, 'system', 'setup'));
      if (!setup.exists()) { if (user) await signOut(auth); setMode('setup'); return; }
      if (!user) { setMode('login'); return; }
      const profile = await getDoc(doc(db, 'users', user.uid));
      if (!profile.exists() || profile.data().active !== true) { await signOut(auth); setMessage('Tài khoản đã bị khóa hoặc không còn quyền truy cập.'); setMode('login'); return; }
      setMode('app');
    } catch { setMessage('Không thể kết nối Firebase. Vui lòng thử lại.'); setMode('login'); }
  }), []);

  const submit = async (event:React.FormEvent) => {
    event.preventDefault(); setMessage('');
    const username = normalizeLoginId(loginId);
    if (!validLoginId(username)) { setMessage('ID gồm 4–32 ký tự: chữ, số, dấu chấm, gạch ngang hoặc gạch dưới.'); return; }
    if (!validPassword(password)) { setMessage('Mật khẩu cần từ 10 đến 128 ký tự.'); return; }
    if (mode === 'setup' && password !== confirmPassword) { setMessage('Mật khẩu nhập lại chưa khớp.'); return; }
    setBusy(true);
    try {
      if (mode === 'setup') {
        const authEmail = `${crypto.randomUUID()}@accounts.hoadonbanle.app`;
        const credential = await createUserWithEmailAndPassword(auth, authEmail, password);
        const stamp = new Date().toISOString(); const batch = writeBatch(db);
        batch.set(doc(db, 'system', 'setup'), { adminUid:credential.user.uid, setupVersion:1, createdAt:stamp });
        batch.set(doc(db, 'users', credential.user.uid), { username, role:'ADMIN', active:true, createdAt:stamp });
        batch.set(doc(db, 'loginIndex', username), { authEmail, uid:credential.user.uid, updatedAt:stamp });
        await batch.commit(); setMode('app');
      } else {
        const index = await getDoc(doc(db, 'loginIndex', username));
        if (!index.exists()) throw new Error('ID đăng nhập hoặc mật khẩu không đúng.');
        await signInWithEmailAndPassword(auth, String(index.data().authEmail), password);
      }
    } catch (error) {
      const code = typeof error === 'object' && error && 'code' in error ? String(error.code) : '';
      if (code.includes('operation-not-allowed')) setMessage('Firebase chưa bật đăng nhập Email/Mật khẩu. Admin cần bật một lần trong Firebase Console.');
      else if (code.includes('permission-denied')) setMessage('Hệ thống đã có Admin hoặc thao tác không được phép.');
      else setMessage(error instanceof Error && !error.message.startsWith('Firebase') ? error.message : 'ID đăng nhập hoặc mật khẩu không đúng.');
    } finally { setBusy(false); }
  };

  if (mode === 'loading') return <main className="auth-loading"><div className="auth-logo">N</div><span>Đang mở hệ thống...</span></main>;
  if (mode === 'app') return <InvoiceApp />;
  return <main className="auth-page">
    <section className="auth-brand"><div className="auth-brand-mark">N</div><div><span>HỆ THỐNG HÓA ĐƠN BÁN LẺ</span><h1>Tạo hóa đơn chỉn chu,<br />quản lý thật nhẹ nhàng.</h1><p>Mỗi tài khoản có không gian dữ liệu và hạn mức xuất hóa đơn riêng.</p></div><small>Quản lý thương hiệu · Đối tác · Hạn mức</small></section>
    <section className="auth-panel"><form className="auth-card" onSubmit={(event) => void submit(event)}>
      <span className="eyebrow">{mode === 'setup' ? 'Thiết lập lần đầu' : 'Khu vực bảo mật'}</span><h2>{mode === 'setup' ? 'Khởi tạo tài khoản Admin' : 'Đăng nhập'}</h2>
      <p>{mode === 'setup' ? 'Tự đặt ID và mật khẩu Admin đầu tiên. Sau bước này chỉ Admin mới tạo được tài khoản khách.' : 'Nhập ID và mật khẩu do Admin đã cấp.'}</p>
      {message && <div className="auth-message">{message}</div>}
      <label><span>ID đăng nhập</span><input autoFocus autoComplete="username" value={loginId} onChange={(event) => setLoginId(event.target.value)} placeholder={mode === 'setup' ? 'Ví dụ: nero.admin' : 'Nhập ID đăng nhập'} required minLength={4} maxLength={32} /></label>
      <label><span>Mật khẩu</span><input type="password" autoComplete={mode === 'setup' ? 'new-password' : 'current-password'} value={password} onChange={(event) => setPassword(event.target.value)} placeholder="Tối thiểu 10 ký tự" required minLength={10} maxLength={128} /></label>
      {mode === 'setup' && <label><span>Nhập lại mật khẩu</span><input type="password" autoComplete="new-password" value={confirmPassword} onChange={(event) => setConfirmPassword(event.target.value)} placeholder="Nhập lại mật khẩu" required minLength={10} maxLength={128} /></label>}
      <button disabled={busy} type="submit">{busy ? 'Đang xử lý...' : mode === 'setup' ? 'Tạo Admin và vào hệ thống' : 'Đăng nhập'} <span>→</span></button>
      <small>Tài khoản dùng Firebase Authentication, không liên quan đến tài khoản ChatGPT.</small>
    </form></section>
  </main>;
}
