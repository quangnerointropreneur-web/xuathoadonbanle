'use client';

/* eslint-disable @next/next/no-img-element -- Invoice assets use tokenized dynamic URLs and must remain raw images for HTML-to-image export. */

import { useEffect, useMemo, useState } from 'react';

type Item = { id: number; name: string; quantity: number; unitPrice: number };
type Partner = {
  id: string; username: string; display_name: string; invoice_prefix: string; tagline?: string; phone?: string; email?: string;
  logo_url?: string; address?: string; tax_code?: string; signer_name?: string; signature_url?: string; bank_name?: string; bank_account?: string; bank_account_name?: string; qr_url?: string;
  invoice_limit: number; invoice_used: number; active: number;
};
type Invoice = { id: string; invoice_number: string; invoice_date: string; customer_name: string; phone?: string; total: number; exported: number };
const currency = new Intl.NumberFormat('vi-VN');
const localDate = () => {
  const now = new Date();
  const offset = now.getTimezoneOffset() * 60_000;
  return new Date(now.getTime() - offset).toISOString().slice(0, 10);
};

export default function InvoiceApp() {
  const [screen, setScreen] = useState<'create' | 'invoices' | 'partners' | 'settings'>('create');
  const [selectedPartnerId, setSelectedPartnerId] = useState<string | null>(null);
  const [mobileTab, setMobileTab] = useState<'edit' | 'preview'>('edit');
  const [invoiceDate, setInvoiceDate] = useState(localDate);
  const [customer, setCustomer] = useState({
    name: 'CÔNG TY TNHH MẪU MINH AN', tax: '0100000000',
    address: '123 Đường Mẫu, phường Minh Khai, Thành phố Hà Nội, Việt Nam', phone: '0900 000 000',
  });
  const [items, setItems] = useState<Item[]>([{ id: 1, name: 'Bó hoa', quantity: 1, unitPrice: 200000 }]);
  const [discountType, setDiscountType] = useState<'VND' | '%'>('VND');
  const [discount, setDiscount] = useState(0);
  const [partners, setPartners] = useState<Partner[]>([]);
  const [invoices, setInvoices] = useState<Invoice[]>([]);
  const [role, setRole] = useState<'ADMIN' | 'PARTNER'>('PARTNER');
  const [exporting, setExporting] = useState(false);
  const [exportedNumber, setExportedNumber] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const fallbackPartner: Partner = { id:'demo-partner', username:'demo.partner', display_name:'CỬA HÀNG MẪU MINH AN', invoice_prefix:'DEMO', phone:'0900 000 000', email:'hello@example.com', address:'123 Đường Mẫu, Hà Nội, Việt Nam', signer_name:'Nguyễn Văn A', bank_name:'NGÂN HÀNG MẪU', bank_account:'0000 000 000', bank_account_name:'NGUYEN VAN A', invoice_limit:100, invoice_used:0, active:1 };
  const partner = partners.find((item) => item.id === selectedPartnerId) ?? partners[0] ?? fallbackPartner;
  const invoiceNumber = exportedNumber ?? `${partner.invoice_prefix}.${invoiceDate.replaceAll('-', '')}.${String(partner.invoice_used + 1).padStart(4, '0')}`;
  const subtotal = useMemo(() => items.reduce((sum, item) => sum + item.quantity * item.unitPrice, 0), [items]);
  const discountAmount = Math.min(subtotal, discountType === '%' ? subtotal * discount / 100 : discount);
  const total = subtotal - discountAmount;

  const loadDashboard = async () => {
    const response = await fetch('/api/dashboard', { cache: 'no-store' });
    const data = await response.json() as { error?: string; role?: 'ADMIN' | 'PARTNER'; partners?: Partner[]; invoices?: Invoice[] };
    if (response.status === 401) { window.location.reload(); return; }
    if (!response.ok) { setNotice(data.error ?? 'Không thể tải dữ liệu.'); return; }
    setRole(data.role ?? 'PARTNER'); setPartners(data.partners ?? []); setInvoices(data.invoices ?? []);
  };

  useEffect(() => {
    let active = true;
    void fetch('/api/dashboard', { cache: 'no-store' })
      .then(async (response) => ({ response, data: await response.json() as { error?: string; role?: 'ADMIN' | 'PARTNER'; partners?: Partner[]; invoices?: Invoice[] } }))
      .then(({ response, data }) => {
        if (!active) return;
        if (response.status === 401) { window.location.reload(); return; }
        if (!response.ok) { setNotice(data.error ?? 'Không thể tải dữ liệu.'); return; }
        setRole(data.role ?? 'PARTNER');
        setPartners(data.partners ?? []);
        setInvoices(data.invoices ?? []);
      })
      .catch(() => { if (active) setNotice('Không thể tải dữ liệu.'); });
    return () => { active = false; };
  }, []);

  const logout = async () => {
    await fetch('/api/auth/logout', { method:'POST' });
    window.location.reload();
  };

  const updateItem = (id: number, patch: Partial<Item>) => setItems((all) => all.map((item) => item.id === id ? { ...item, ...patch } : item));
  const addItem = () => setItems((all) => [...all, { id: Date.now(), name: '', quantity: 1, unitPrice: 0 }]);

  const renderExport = async (mode: 'pdf' | 'image' | 'print') => {
    const node = document.getElementById('invoice-preview');
    if (!node) return;
    if (mode === 'print') { window.print(); return; }
    const { toPng } = await import('html-to-image');
    const dataUrl = await toPng(node, { pixelRatio: 2.4, backgroundColor: '#ffffff', cacheBust: true });
    if (mode === 'image') {
      const link = document.createElement('a'); link.download = `Hoa-don_${invoiceNumber}.png`; link.href = dataUrl; link.click(); return;
    }
    const { jsPDF } = await import('jspdf');
    const pdf = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4', compress: true });
    pdf.addImage(dataUrl, 'PNG', 0, 0, 210, 297, undefined, 'FAST');
    pdf.save(`Hoa-don_${invoiceNumber}.pdf`);
  };

  const exportInvoice = async (mode: 'pdf' | 'image' | 'print') => {
    if (exporting) return;
    setExporting(true); setNotice(null);
    try {
      if (!exportedNumber) {
        const response = await fetch('/api/invoices/export', { method:'POST', headers:{ 'Content-Type':'application/json' }, body:JSON.stringify({ partnerId:partner.id, invoiceDate, customer, items, discountType, discountValue:discount }) });
        const data = await response.json() as { error?:string; invoice?:{ invoiceNumber:string } };
        if (!response.ok || !data.invoice) throw new Error(data.error ?? 'Không thể xuất hóa đơn.');
        setExportedNumber(data.invoice.invoiceNumber);
        setNotice(`Đã lưu và xuất ${data.invoice.invoiceNumber}. Quota chỉ được trừ một lần.`);
        await loadDashboard();
      }
      await renderExport(mode);
    } catch (error) { setNotice(error instanceof Error ? error.message : 'Có lỗi xảy ra.'); }
    finally { setExporting(false); }
  };

  return (
    <main className="app-shell">
      <aside className="side-rail" aria-label="Điều hướng">
        <div className="brand-mark">N</div>
        <nav>
          <button onClick={() => setScreen('create')} className={`rail-button ${screen === 'create' ? 'active' : ''}`} aria-label="Tạo hóa đơn">＋</button>
          <button onClick={() => setScreen('invoices')} className={`rail-button ${screen === 'invoices' ? 'active' : ''}`} aria-label="Danh sách hóa đơn">▤</button>
          {role === 'ADMIN' && <button onClick={() => setScreen('partners')} className={`rail-button ${screen === 'partners' ? 'active' : ''}`} aria-label="Đối tác">♙</button>}
        </nav>
        {role === 'ADMIN' && <button onClick={() => setScreen('settings')} className={`rail-button rail-bottom ${screen === 'settings' ? 'active' : ''}`} aria-label="Thông tin hóa đơn">⚙</button>}
      </aside>

      <section className="workspace">
        <header className="topbar">
          <div><span className="eyebrow">{role === 'ADMIN' ? 'Quản trị hệ thống' : 'Hóa đơn bán lẻ'}</span><h1>{screen === 'create' ? 'Tạo hóa đơn' : screen === 'invoices' ? 'Hóa đơn đã tạo' : screen === 'partners' ? 'Quản lý đối tác' : 'Thông tin hóa đơn'}</h1></div>
          <div className="topbar-actions"><div className="quota-chip"><i /> Còn <strong>{Math.max(0, partner.invoice_limit - partner.invoice_used)}</strong> lượt xuất</div><button onClick={role === 'ADMIN' ? () => setScreen('settings') : undefined} className="avatar" aria-label={role === 'ADMIN' ? 'Thông tin hóa đơn' : 'Tài khoản đối tác'}>{partner.display_name.charAt(0)}</button><button className="logout-button" onClick={() => void logout()}>Đăng xuất</button></div>
        </header>

        {notice && <button className="notice" onClick={() => setNotice(null)}>{notice}<span>×</span></button>}

        {screen === 'create' && <div className="mobile-tabs">
          <button className={mobileTab === 'edit' ? 'active' : ''} onClick={() => setMobileTab('edit')}>Nhập thông tin</button>
          <button className={mobileTab === 'preview' ? 'active' : ''} onClick={() => setMobileTab('preview')}>Xem hóa đơn</button>
        </div>}

        {screen === 'create' && <div className="builder-grid">
          <section className={`editor-panel ${mobileTab === 'edit' ? 'mobile-active' : ''}`}>
            <SectionTitle number="01" title="Thông tin chung" extra={<span className="saved"><i /> Đã lưu</span>} />
            <div className="field-grid two">
              <Field label="Số hóa đơn"><input value={invoiceNumber} readOnly /></Field>
              <Field label="Ngày lập"><input type="date" value={invoiceDate} onChange={(event) => { setInvoiceDate(event.target.value); setExportedNumber(null); }} /></Field>
            </div>
            <Divider />

            <SectionTitle number="02" title="Khách hàng" />
            <div className="field-grid">
              <Field label="Họ và tên / Tên công ty" required><input value={customer.name} onChange={(e) => setCustomer({ ...customer, name: e.target.value })} /></Field>
              <div className="field-grid two">
                <Field label="Mã số thuế"><input value={customer.tax} onChange={(e) => setCustomer({ ...customer, tax: e.target.value })} /></Field>
                <Field label="Số điện thoại"><input value={customer.phone} onChange={(e) => setCustomer({ ...customer, phone: e.target.value })} /></Field>
              </div>
              <Field label="Địa chỉ"><textarea rows={2} value={customer.address} onChange={(e) => setCustomer({ ...customer, address: e.target.value })} /></Field>
            </div>
            <Divider />

            <SectionTitle number="03" title="Sản phẩm" extra={<button className="add-button" onClick={addItem}>＋ Thêm sản phẩm</button>} />
            <div className="items-editor">
              <div className="item-labels"><span>Sản phẩm</span><span>SL</span><span>Đơn giá</span><span>Thành tiền</span><span /></div>
              {items.map((item) => <div className="item-row" key={item.id}>
                <input aria-label="Tên sản phẩm" placeholder="Tên sản phẩm" value={item.name} onChange={(e) => updateItem(item.id, { name: e.target.value })} />
                <input aria-label="Số lượng" type="number" min="1" value={item.quantity} onChange={(e) => updateItem(item.id, { quantity: Number(e.target.value) })} />
                <div className="money-input"><input aria-label="Đơn giá" type="number" min="0" value={item.unitPrice || ''} onChange={(e) => updateItem(item.id, { unitPrice: Number(e.target.value) })} /><span>đ</span></div>
                <strong>{currency.format(item.quantity * item.unitPrice)} đ</strong>
                <button aria-label="Xóa" onClick={() => setItems((all) => all.filter((x) => x.id !== item.id))}>×</button>
              </div>)}
            </div>

            <div className="calculation-box">
              <div className="discount-field"><label htmlFor="discount">Chiết khấu</label><div><input id="discount" type="number" min="0" value={discount} onChange={(e) => setDiscount(Number(e.target.value))} /><select value={discountType} onChange={(e) => setDiscountType(e.target.value as 'VND' | '%')}><option>VND</option><option>%</option></select></div></div>
              <div className="mini-totals"><p><span>Tổng cộng</span><strong>{currency.format(subtotal)} đ</strong></p><p><span>Chiết khấu</span><strong>− {currency.format(discountAmount)} đ</strong></p><p className="grand"><span>Thanh toán</span><strong>{currency.format(total)} đ</strong></p></div>
            </div>
          </section>

          <aside className={`preview-panel ${mobileTab === 'preview' ? 'mobile-active' : ''}`}>
            <div className="preview-toolbar"><div><i /> Preview trực tiếp</div><div className="zoom"><button>−</button><span>78%</span><button>＋</button></div></div>
            <InvoicePreview partner={partner} invoiceNumber={invoiceNumber} invoiceDate={invoiceDate} customer={customer} items={items} subtotal={subtotal} discount={discountAmount} total={total} />
          </aside>
        </div>}

        {screen === 'invoices' && <InvoiceHistory invoices={invoices} onCreate={() => setScreen('create')} />}
        {screen === 'partners' && role === 'ADMIN' && <PartnerAdmin partners={partners} onUpdated={loadDashboard} onEdit={(partnerId) => { setSelectedPartnerId(partnerId); setScreen('settings'); }} />}
        {screen === 'settings' && role === 'ADMIN' && <PartnerSettings key={partner.id} partner={partner} onUpdated={loadDashboard} />}

        {screen === 'create' && <footer className="action-bar">
          <div className="save-status"><span>✓</span><p><strong>Bản nháp đã được lưu</strong><small>Cập nhật vừa xong</small></p></div>
          <div className="actions"><button onClick={() => void exportInvoice('image')}>▣&nbsp; Xuất ảnh</button><button onClick={() => void exportInvoice('print')}>⌁&nbsp; In</button><button disabled={exporting || partner.invoice_used >= partner.invoice_limit} onClick={() => void exportInvoice('pdf')} className="primary">{exporting ? 'Đang xuất...' : exportedNumber ? 'Tải lại PDF' : 'Xuất hóa đơn'} <span>↗</span></button></div>
        </footer>}
      </section>
    </main>
  );
}

function SectionTitle({ number, title, extra }: { number: string; title: string; extra?: React.ReactNode }) {
  return <div className="section-heading"><div><span className="step-number">{number}</span><h2>{title}</h2></div>{extra}</div>;
}
function Divider() { return <div className="divider" />; }
function Field({ label, required, children }: { label: string; required?: boolean; children: React.ReactNode }) {
  return <label><span>{label} {required && <b>*</b>}</span>{children}</label>;
}

function InvoiceHistory({ invoices, onCreate }: { invoices: Invoice[]; onCreate: () => void }) {
  const [query, setQuery] = useState('');
  const filtered = invoices.filter((invoice) => [invoice.invoice_number, invoice.customer_name, invoice.phone].some((value) => value?.toLowerCase().includes(query.toLowerCase())));
  return <section className="content-page">
    <div className="page-intro"><div><span className="eyebrow">Lịch sử xuất hóa đơn</span><h2>Hóa đơn của tôi</h2><p>{invoices.length} hóa đơn đã được lưu với snapshot thương hiệu tại thời điểm xuất.</p></div><button className="page-primary" onClick={onCreate}>＋ Tạo hóa đơn</button></div>
    <div className="list-card"><div className="list-tools"><div className="search-box">⌕<input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Tìm số hóa đơn, khách hàng, số điện thoại..." /></div><span>{filtered.length} kết quả</span></div>
      <div className="data-table"><div className="table-head"><span>Số hóa đơn</span><span>Ngày</span><span>Khách hàng</span><span>Tổng tiền</span><span>Trạng thái</span><span /></div>
        {filtered.length ? filtered.map((invoice) => <div className="table-row" key={invoice.id}><strong>{invoice.invoice_number}</strong><span>{invoice.invoice_date.split('-').reverse().join('/')}</span><div><strong>{invoice.customer_name}</strong><small>{invoice.phone || 'Không có SĐT'}</small></div><strong>{currency.format(invoice.total)} đ</strong><span className="exported-badge">Đã xuất</span><button className="more-button" title="Tải lại không trừ quota" onClick={() => window.print()}>⌁ In</button></div>) : <div className="empty-state"><span>▤</span><h3>Chưa có hóa đơn phù hợp</h3><p>Tạo hóa đơn đầu tiên hoặc thử từ khóa khác.</p></div>}
      </div>
    </div>
  </section>;
}

function PartnerAdmin({ partners, onUpdated, onEdit }: { partners: Partner[]; onUpdated: () => Promise<void>; onEdit: (partnerId:string) => void }) {
  const [busy, setBusy] = useState<string | null>(null);
  const [message, setMessage] = useState('');
  const [showCreate, setShowCreate] = useState(false);
  const [form, setForm] = useState({ displayName:'', username:'', password:'', email:'', prefix:'', invoiceLimit:100 });
  const addQuota = async (partnerId: string, amount: number) => {
    setBusy(partnerId); setMessage('');
    const response = await fetch('/api/partners/quota', { method:'POST', headers:{ 'Content-Type':'application/json' }, body:JSON.stringify({ partnerId, amount, note:`Admin +${amount} invoices` }) });
    const data = await response.json() as { error?:string };
    if (!response.ok) setMessage(data.error ?? 'Không thể cập nhật quota.'); else { setMessage(`Đã cấp thêm ${amount} lượt.`); await onUpdated(); }
    setBusy(null);
  };
  const createPartner = async (event: React.FormEvent) => {
    event.preventDefault(); setBusy('create'); setMessage('');
    const response = await fetch('/api/partners', { method:'POST', headers:{ 'Content-Type':'application/json' }, body:JSON.stringify(form) });
    const data = await response.json() as { error?:string };
    if (!response.ok) setMessage(data.error ?? 'Không thể tạo đối tác.');
    else { setMessage(`Đã tạo tài khoản ${form.username}. Khách có thể đăng nhập bằng ID và mật khẩu bạn vừa đặt.`); setShowCreate(false); setForm({ displayName:'',username:'',password:'',email:'',prefix:'',invoiceLimit:100 }); await onUpdated(); }
    setBusy(null);
  };
  const togglePartner = async (partner: Partner) => {
    setBusy(partner.id); setMessage('');
    const response = await fetch('/api/partners', { method:'PATCH', headers:{ 'Content-Type':'application/json' }, body:JSON.stringify({ partnerId:partner.id, active:!partner.active }) });
    const data = await response.json() as { error?:string };
    if (!response.ok) setMessage(data.error ?? 'Không thể cập nhật trạng thái.'); else { setMessage(partner.active ? 'Đã khóa tài khoản.' : 'Đã mở lại tài khoản.'); await onUpdated(); }
    setBusy(null);
  };
  return <section className="content-page">
    <div className="page-intro"><div><span className="eyebrow">Admin workspace</span><h2>Đối tác</h2><p>Theo dõi quota và trạng thái tài khoản trên một màn hình gọn.</p></div><button className="page-primary" onClick={() => setShowCreate((value) => !value)}>{showCreate ? 'Đóng' : '＋ Tạo đối tác'}</button></div>
    {message && <div className="inline-message">{message}</div>}
    {showCreate && <form className="create-partner" onSubmit={(event) => void createPartner(event)}><div><span className="eyebrow">Tài khoản đối tác mới</span><h3>Cấp quyền xuất hóa đơn</h3></div><div className="login-flow-note"><strong>Admin cấp tài khoản trực tiếp</strong><span>1. Đặt ID và mật khẩu cho khách.</span><span>2. Gửi thông tin đăng nhập cho khách.</span><span>3. Khách đăng nhập và chỉ thấy dữ liệu của mình.</span></div><div className="create-fields"><Field label="Tên hiển thị" required><input value={form.displayName} onChange={(e) => setForm({ ...form, displayName:e.target.value })} placeholder="NANA FRUITS & FLOWERS" /></Field><Field label="ID đăng nhập" required><input value={form.username} onChange={(e) => setForm({ ...form, username:e.target.value })} placeholder="nana.partner" minLength={4} maxLength={32} /></Field><Field label="Mật khẩu" required><input type="password" autoComplete="new-password" value={form.password} onChange={(e) => setForm({ ...form, password:e.target.value })} placeholder="Tối thiểu 10 ký tự" minLength={10} maxLength={128} /></Field><Field label="Email liên hệ"><input type="email" value={form.email} onChange={(e) => setForm({ ...form, email:e.target.value })} placeholder="partner@example.com" /></Field><Field label="Prefix" required><input value={form.prefix} onChange={(e) => setForm({ ...form, prefix:e.target.value.toUpperCase() })} placeholder="NANA" /></Field><Field label="Quota ban đầu"><input type="number" min="0" value={form.invoiceLimit} onChange={(e) => setForm({ ...form, invoiceLimit:Number(e.target.value) })} /></Field><button disabled={busy === 'create'} className="page-primary" type="submit">{busy === 'create' ? 'Đang tạo...' : 'Tạo tài khoản'}</button></div></form>}
    <div className="quota-overview"><div><span>TỔNG ĐỐI TÁC</span><strong>{partners.length}</strong><small>{partners.filter((p) => p.active).length} đang hoạt động</small></div><div><span>TỔNG QUOTA</span><strong>{currency.format(partners.reduce((sum, p) => sum + p.invoice_limit, 0))}</strong><small>{currency.format(partners.reduce((sum, p) => sum + p.invoice_used, 0))} đã sử dụng</small></div><div><span>CÒN LẠI</span><strong>{currency.format(partners.reduce((sum, p) => sum + p.invoice_limit - p.invoice_used, 0))}</strong><small>Lượt có thể xuất</small></div></div>
    <div className="list-card partner-list"><div className="data-table"><div className="table-head partner-columns"><span>Đối tác</span><span>ID đăng nhập</span><span>Giới hạn</span><span>Đã xuất</span><span>Còn lại</span><span>Trạng thái</span><span /></div>
      {partners.map((partner) => <div className="table-row partner-columns" key={partner.id}><div className="partner-name"><span>{partner.display_name.charAt(0)}</span><div><strong>{partner.display_name}</strong><small>Prefix: {partner.invoice_prefix}</small></div></div><span>{partner.username}</span><strong>{partner.invoice_limit}</strong><span>{partner.invoice_used}</span><strong>{Math.max(0, partner.invoice_limit - partner.invoice_used)}</strong><button disabled={busy === partner.id} onClick={() => void togglePartner(partner)} className={partner.active ? 'active-badge' : 'disabled-badge'}>{partner.active ? 'Hoạt động' : 'Đã khóa'}</button><div className="row-actions"><button className="edit-button" onClick={() => onEdit(partner.id)}>Cấu hình</button><button disabled={busy === partner.id} className="quota-button" onClick={() => void addQuota(partner.id, 100)}>＋100</button></div></div>)}
    </div></div>
  </section>;
}

function PartnerSettings({ partner, onUpdated }: { partner: Partner; onUpdated: () => Promise<void> }) {
  const fromPartner = (item: Partner) => ({
    displayName:item.display_name ?? '', prefix:item.invoice_prefix ?? '', logoUrl:item.logo_url ?? '', phone:item.phone ?? '', email:item.email ?? '',
    address:item.address ?? '', taxCode:item.tax_code ?? '', signerName:item.signer_name ?? '', signatureUrl:item.signature_url ?? '', bankName:item.bank_name ?? '',
    bankAccount:item.bank_account ?? '', bankAccountName:item.bank_account_name ?? '', qrUrl:item.qr_url ?? '',
  });
  const [form, setForm] = useState(() => fromPartner(partner));
  const [newPassword, setNewPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const save = async (event: React.FormEvent) => {
    event.preventDefault(); setBusy(true); setMessage('');
    const response = await fetch('/api/partners', { method:'PATCH', headers:{ 'Content-Type':'application/json' }, body:JSON.stringify({ partnerId:partner.id, branding:form }) });
    const data = await response.json() as { error?:string };
    if (!response.ok) setMessage(data.error ?? 'Không thể lưu thông tin.'); else { setMessage('Đã lưu. Mẫu hóa đơn mới sẽ dùng thông tin này.'); await onUpdated(); }
    setBusy(false);
  };
  const upload = async (file: File, type: 'logo' | 'signature' | 'qr') => {
    setBusy(true); setMessage(`Đang tải ${type === 'logo' ? 'logo' : type === 'signature' ? 'chữ ký' : 'QR'}...`);
    const body = new FormData(); body.set('partnerId', partner.id); body.set('type', type); body.set('file', file);
    const response = await fetch('/api/partners/assets', { method:'POST', body });
    const data = await response.json() as { error?:string; url?:string };
    if (!response.ok || !data.url) setMessage(data.error ?? 'Không thể tải ảnh.');
    else { const key = type === 'logo' ? 'logoUrl' : type === 'signature' ? 'signatureUrl' : 'qrUrl'; setForm((current) => ({ ...current, [key]:data.url! })); setMessage('Ảnh đã tải lên. Bấm “Lưu thông tin hóa đơn” để áp dụng.'); }
    setBusy(false);
  };

  const resetPassword = async (event:React.FormEvent) => {
    event.preventDefault(); setBusy(true); setMessage('');
    const response = await fetch('/api/partners', { method:'PATCH', headers:{ 'Content-Type':'application/json' }, body:JSON.stringify({ partnerId:partner.id, password:newPassword }) });
    const data = await response.json() as { error?:string };
    if (!response.ok) setMessage(data.error ?? 'Không thể đổi mật khẩu.'); else { setMessage(`Đã đặt mật khẩu mới cho ${partner.username}. Các phiên đăng nhập cũ đã được đăng xuất.`); setNewPassword(''); }
    setBusy(false);
  };

  return <section className="content-page settings-page">
    <div className="page-intro"><div><span className="eyebrow">Cấu hình theo đối tác</span><h2>Thông tin hiển thị trên hóa đơn</h2><p>Đang chỉnh cho <strong>{partner.display_name}</strong>. Hóa đơn đã xuất trước đây vẫn giữ nguyên snapshot cũ.</p></div><button form="partner-settings-form" disabled={busy} className="page-primary" type="submit">{busy ? 'Đang xử lý...' : 'Lưu thông tin hóa đơn'}</button></div>
    {message && <div className="inline-message">{message}</div>}
    <form className="credential-card" onSubmit={(event) => void resetPassword(event)}><div><span className="eyebrow">Tài khoản đăng nhập</span><h3>{partner.username}</h3><p>Admin có thể đặt lại mật khẩu; khách sẽ bị đăng xuất khỏi các phiên cũ.</p></div><Field label="Mật khẩu mới" required><input type="password" autoComplete="new-password" value={newPassword} onChange={(event) => setNewPassword(event.target.value)} placeholder="Tối thiểu 10 ký tự" minLength={10} maxLength={128} /></Field><button disabled={busy || !newPassword} className="page-primary" type="submit">Đặt lại mật khẩu</button></form>
    <form id="partner-settings-form" onSubmit={(event) => void save(event)} className="settings-grid">
      <div className="settings-card"><div className="settings-card-title"><span>01</span><div><h3>Thương hiệu</h3><p>Tên và thông tin nhận diện ở đầu/cuối hóa đơn.</p></div></div><div className="field-grid two"><Field label="Tên hiển thị" required><input value={form.displayName} onChange={(e) => setForm({ ...form, displayName:e.target.value })} /></Field><Field label="Prefix số hóa đơn" required><input value={form.prefix} onChange={(e) => setForm({ ...form, prefix:e.target.value.toUpperCase() })} /></Field></div><AssetField label="Logo thương hiệu" value={form.logoUrl} onFile={(file) => void upload(file, 'logo')} onClear={() => setForm({ ...form, logoUrl:'' })} /></div>
      <div className="settings-card"><div className="settings-card-title"><span>02</span><div><h3>Thông tin liên hệ</h3><p>Hiển thị trong footer và phần thông tin đơn vị bán.</p></div></div><div className="field-grid two"><Field label="Số điện thoại"><input value={form.phone} onChange={(e) => setForm({ ...form, phone:e.target.value })} /></Field><Field label="Email"><input type="email" value={form.email} onChange={(e) => setForm({ ...form, email:e.target.value })} /></Field><Field label="Mã số thuế"><input value={form.taxCode} onChange={(e) => setForm({ ...form, taxCode:e.target.value })} /></Field><Field label="Tên người lập hóa đơn"><input value={form.signerName} onChange={(e) => setForm({ ...form, signerName:e.target.value })} /></Field></div><Field label="Địa chỉ"><textarea rows={3} value={form.address} onChange={(e) => setForm({ ...form, address:e.target.value })} /></Field><AssetField label="Ảnh chữ ký" value={form.signatureUrl} onFile={(file) => void upload(file, 'signature')} onClear={() => setForm({ ...form, signatureUrl:'' })} /></div>
      <div className="settings-card payment-settings"><div className="settings-card-title"><span>03</span><div><h3>Thông tin thanh toán</h3><p>Để trống toàn bộ nếu không muốn hiển thị khu vực này.</p></div></div><div className="field-grid two"><Field label="Tên ngân hàng"><input value={form.bankName} onChange={(e) => setForm({ ...form, bankName:e.target.value })} placeholder="Ngân hàng Mẫu" /></Field><Field label="Số tài khoản"><input value={form.bankAccount} onChange={(e) => setForm({ ...form, bankAccount:e.target.value })} /></Field></div><Field label="Chủ tài khoản"><input value={form.bankAccountName} onChange={(e) => setForm({ ...form, bankAccountName:e.target.value })} /></Field><AssetField label="QR thanh toán" value={form.qrUrl} onFile={(file) => void upload(file, 'qr')} onClear={() => setForm({ ...form, qrUrl:'' })} /></div>
    </form>
  </section>;
}

function AssetField({ label, value, onFile, onClear }: { label:string; value:string; onFile:(file:File) => void; onClear:() => void }) {
  return <div className="asset-field"><span>{label}</span><div className="asset-control">{value ? <img src={value} alt={label} /> : <div className="asset-empty">Ảnh chưa được tải</div>}<label className="upload-button">Chọn ảnh<input type="file" accept="image/png,image/jpeg,image/webp" onChange={(event) => { const file = event.target.files?.[0]; if (file) onFile(file); event.target.value=''; }} /></label>{value && <button type="button" onClick={onClear}>Xóa</button>}</div></div>;
}

function InvoicePreview({ partner, invoiceNumber, invoiceDate, customer, items, subtotal, discount, total }: {
  partner: Partner; invoiceNumber: string; invoiceDate: string; customer: { name: string; tax: string; address: string; phone: string }; items: Item[]; subtotal: number; discount: number; total: number;
}) {
  return <article className="invoice-paper" id="invoice-preview">
    <div className="invoice-accent" />
    <header className="invoice-header">
      <div className="issuer"><div className="invoice-logo">{partner.logo_url ? <img src={partner.logo_url} alt="Logo" /> : partner.display_name.charAt(0)}</div><div><strong>{partner.display_name}</strong>{partner.address && <small>{partner.address}</small>}</div></div>
      <div className="invoice-title"><h2>HÓA ĐƠN BÁN LẺ</h2><span>RETAIL INVOICE</span></div>
    </header>
    <section className="invoice-meta"><div><small>SỐ HÓA ĐƠN</small><strong>{invoiceNumber}</strong></div><div><small>NGÀY LẬP</small><strong>{new Intl.DateTimeFormat('vi-VN', { day:'2-digit', month:'2-digit', year:'numeric' }).format(new Date(`${invoiceDate}T00:00:00`))}</strong></div></section>
    <section className="customer-block"><small>KHÁCH HÀNG</small><h3>{customer.name || 'Tên khách hàng'}</h3>{customer.tax && <p>MST: <strong>{customer.tax}</strong></p>}{customer.address && <p>{customer.address}</p>}{customer.phone && <p>Điện thoại: {customer.phone}</p>}</section>
    <table className="invoice-table"><thead><tr><th>STT</th><th>SẢN PHẨM</th><th>SL</th><th>ĐƠN GIÁ</th><th>THÀNH TIỀN</th></tr></thead><tbody>
      {items.map((item, index) => <tr key={item.id}><td>{String(index + 1).padStart(2, '0')}</td><td>{item.name || 'Sản phẩm mới'}</td><td>{item.quantity}</td><td>{currency.format(item.unitPrice)} đ</td><td>{currency.format(item.quantity * item.unitPrice)} đ</td></tr>)}
      {items.length < 3 && <tr className="empty-row"><td colSpan={5} /></tr>}
    </tbody></table>
    <section className="invoice-summary"><div className="signature"><span>LẬP HÓA ĐƠN</span>{partner.signature_url ? <img src={partner.signature_url} alt="Chữ ký" /> : <div>{partner.signer_name?.split(' ').at(-1) ?? ''}</div>}<strong>{partner.signer_name}</strong></div><div className="summary-lines"><p><span>TỔNG CỘNG</span><strong>{currency.format(subtotal)} đ</strong></p><p><span>CHIẾT KHẤU</span><strong>{currency.format(discount)} đ</strong></p><p className="payable"><span>THANH TOÁN</span><strong>{currency.format(total)} đ</strong></p></div></section>
    {(partner.bank_name || partner.bank_account || partner.qr_url) && <section className="payment-card"><div className={`qr ${partner.qr_url ? 'has-image' : ''}`}>{partner.qr_url ? <img src={partner.qr_url} alt="QR thanh toán" /> : <span>▦</span>}</div><div><small>THÔNG TIN THANH TOÁN</small>{partner.bank_name && <p>Ngân hàng <strong>{partner.bank_name}</strong></p>}{partner.bank_account && <p>Số tài khoản <strong>{partner.bank_account}</strong></p>}{partner.bank_account_name && <p>Chủ tài khoản <strong>{partner.bank_account_name}</strong></p>}</div></section>}
    <footer className="invoice-footer"><div><strong>{partner.display_name}</strong><span>{partner.email}</span>{partner.tax_code && <span>MST: {partner.tax_code}</span>}</div><div><span>{partner.phone}</span><span>{partner.address}</span></div></footer>
  </article>;
}
