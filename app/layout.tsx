import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  metadataBase: new URL(process.env.NEXT_PUBLIC_SITE_URL ?? 'https://hoadonbanle-ce534.web.app'),
  title: 'NERO Invoice — Tạo hóa đơn bán lẻ',
  description: 'Tạo, quản lý và xuất hóa đơn bán lẻ nhanh chóng.',
  openGraph: {
    title: 'NERO Invoice',
    description: 'Tạo hóa đơn bán lẻ nhanh, đẹp và chính xác',
    images: [{ url: '/og.png', width: 1672, height: 941, alt: 'NERO Invoice' }],
  },
  twitter: {
    card: 'summary_large_image', title: 'NERO Invoice',
    description: 'Tạo hóa đơn bán lẻ nhanh, đẹp và chính xác', images: ['/og.png'],
  },
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="vi"><body>{children}</body></html>;
}
