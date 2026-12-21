import type { Metadata, Viewport } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'ProjekRoom — Project & Financial Management',
  description: 'Platform manajemen project, komunikasi tim, progress, dokumen, dan keuangan terpadu.',
  manifest: '/manifest.json',
};

export const viewport: Viewport = {
  themeColor: '#F26B27',
  width: 'device-width',
  initialScale: 1,
  maximumScale: 1,
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="id">
      <body className="min-h-screen bg-[#F8F9FA] text-[#111827]">
        {children}
      </body>
    </html>
  );
}
