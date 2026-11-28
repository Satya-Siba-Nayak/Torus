import type { Metadata, Viewport } from 'next';
import { AppShell } from '@/components/AppShell';
import { ShopProvider } from '@/components/ShopProvider';
import './globals.css';

export const metadata: Metadata = {
  title: 'Torus KiranaOS — Shop OS & Inventory Intelligence',
  description:
    'Voice-first Indian Kirana Shop OS with FEFO Inventory, Khata CRM, Bill OCR, WhatsApp Restock & live MCP Glass Box tracing.',
  manifest: '/manifest.webmanifest',
  icons: {
    icon: '/icons/icon.svg',
    apple: '/icons/icon.svg',
  },
};

export const viewport: Viewport = {
  themeColor: '#0A0A0C',
  width: 'device-width',
  initialScale: 1,
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className="dark">
      <body className="min-h-screen bg-[#0A0A0C] text-zinc-100 antialiased selection:bg-emerald-500/25 selection:text-emerald-200">
        <ShopProvider>
          <AppShell>{children}</AppShell>
        </ShopProvider>
      </body>
    </html>
  );
}
