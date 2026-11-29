import type { Metadata, Viewport } from 'next';
import { AppShell } from '@/components/AppShell';
import { ShopProvider } from '@/components/ShopProvider';
import { ThemeProvider } from '@/components/ThemeProvider';
import './globals.css';

export const metadata: Metadata = {
  title: 'Torus — AI Retail OS',
  description:
    'Voice-first AI retail assistant with FEFO inventory, CBIC GST 2.0 invoicing, customer accounts, Bill OCR, and barcode POS.',
  manifest: '/manifest.webmanifest',
  appleWebApp: {
    capable: true,
    statusBarStyle: 'black-translucent',
    title: 'Torus',
  },
  icons: {
    icon: [
      { url: '/icons/icon.svg?v=3', type: 'image/svg+xml' },
      { url: '/icons/icon-192.png?v=3', sizes: '192x192', type: 'image/png' },
      { url: '/icons/icon-512.png?v=3', sizes: '512x512', type: 'image/png' },
      { url: '/favicon.ico?v=3', sizes: 'any' },
    ],
    shortcut: ['/icons/icon.svg?v=3'],
    apple: [{ url: '/icons/apple-touch-icon.png?v=3', sizes: '180x180', type: 'image/png' }],
  },
};

export const viewport: Viewport = {
  themeColor: [
    { media: '(prefers-color-scheme: light)', color: '#F6F6F4' },
    { media: '(prefers-color-scheme: dark)', color: '#0A0A0C' },
  ],
  width: 'device-width',
  initialScale: 1,
};

const THEME_INIT_SCRIPT = `(function(){var m='light';try{var t=localStorage.getItem('torus_theme_v1');if(t==='dark'||t==='light'){m=t;}else if(window.matchMedia&&window.matchMedia('(prefers-color-scheme: dark)').matches){m='dark';}}catch(e){try{if(window.matchMedia&&window.matchMedia('(prefers-color-scheme: dark)').matches){m='dark';}}catch(_){}}try{var r=document.documentElement;r.classList.remove('light','dark');r.classList.add(m);r.setAttribute('data-theme',m);r.style.colorScheme=m;}catch(_){}})();`;

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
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
