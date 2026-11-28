import type { Metadata, Viewport } from 'next';
import { AppShell } from '@/components/AppShell';
import { ShopProvider } from '@/components/ShopProvider';
import { ThemeProvider } from '@/components/ThemeProvider';
import './globals.css';

export const metadata: Metadata = {
  title: 'Torus — AI Retail Assistant & Inventory Intelligence',
  description:
    'Voice-first AI retail assistant with batch inventory, customer accounts, Bill OCR, and live MCP tracing.',
  manifest: '/manifest.webmanifest',
  icons: {
    icon: '/icons/icon.svg',
    apple: '/icons/icon.svg',
  },
};

export const viewport: Viewport = {
  themeColor: '#F6F6F4',
  width: 'device-width',
  initialScale: 1,
};

const THEME_INIT_SCRIPT = `(function(){try{var t=localStorage.getItem('torus_theme_v1');var m=(t==='dark'||t==='light')?t:'light';document.documentElement.classList.remove('light','dark');document.documentElement.classList.add(m);document.documentElement.setAttribute('data-theme',m);document.documentElement.style.colorScheme=m;}catch(e){}})();`;

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className="light" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_INIT_SCRIPT }} />
      </head>
      <body className="min-h-screen antialiased selection:bg-emerald-500/20 selection:text-emerald-700 dark:selection:text-emerald-200">
        <ThemeProvider>
          <ShopProvider>
            <AppShell>{children}</AppShell>
          </ShopProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}
