'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import {
  Boxes,
  ExternalLink,
  FileScan,
  FileSpreadsheet,
  LayoutDashboard,
  Menu,
  MessageSquare,
  Moon,
  Network,
  ReceiptText,
  RotateCcw,
  Settings,
  ShoppingBag,
  Store,
  Sun,
  Terminal,
  Truck,
  Users,
  X,
} from 'lucide-react';
import { ActionSpotlightModal } from '@/components/ActionSpotlightModal';
import { FloatingAssistantWidget } from '@/components/FloatingAssistantWidget';
import { GlassBoxDrawer } from '@/components/GlassBoxDrawer';
import { SettingsModal } from '@/components/SettingsModal';
import { useShop } from '@/components/ShopProvider';
import { useTheme } from '@/components/ThemeProvider';
import { ADDON_CATALOG, removeAddon, useInstalledAddons, type AddonId } from '@/lib/addon-catalog';

interface NavItem {
  href: string;
  label: string;
  icon: React.ComponentType<{ className?: string; strokeWidth?: number }>;
  badge?: string | number;
  alertDot?: boolean;
  addonId?: AddonId;
}

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname() || '/';
  const router = useRouter();
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const installedAddonIds = useInstalledAddons();
  const { theme, setTheme, toggleTheme } = useTheme();

  const {
    dashboard,
    aiStatus,
    traces,
    sseConnected,
    drawerOpen,
    setDrawerOpen,
    settingsOpen,
    setSettingsOpen,
    toast,
    busy,
    handleResetDemo,
    updateAiStatus,
  } = useShop();

  const skus = dashboard?.skus ?? [];
  const customers = dashboard?.customers ?? [];
  const expiringCount = skus.filter((s) => s.has_expiring_tomorrow).length;
  const lowStockCount = skus.filter((s) => s.is_low_stock).length;

  const ordersCount = dashboard?.salesOrders?.length ?? 0;
  const unpaidInvoices =
    dashboard?.invoices?.filter((i) => i.status !== 'paid').length ?? 0;

  const workspaceNav: NavItem[] = [
    { href: '/', label: 'Overview', icon: LayoutDashboard },
    { href: '/assistant', label: 'Assistant', icon: MessageSquare },
  ];

  const erpNav: NavItem[] = [
    {
      href: '/inventory',
      label: 'Inventory',
      icon: Boxes,
      badge: skus.length || undefined,
      alertDot: expiringCount > 0,
    },
    {
      href: '/crm',
      label: 'CRM & Customers',
      icon: Users,
      badge: customers.length || undefined,
    },
    {
      href: '/sales',
      label: 'Sales Orders',
      icon: ShoppingBag,
      badge: ordersCount || undefined,
    },
    {
      href: '/invoicing',
      label: 'Invoicing',
      icon: FileSpreadsheet,
      badge: unpaidInvoices || undefined,
      alertDot: unpaidInvoices > 0,
    },
    { href: '/ledger', label: 'Transactions', icon: ReceiptText },
  ];

  const supplyNav: NavItem[] = [
    { href: '/bills', label: 'Bill Scanner', icon: FileScan },
    {
      href: '/restock',
      label: 'Suppliers',
      icon: Truck,
      badge: lowStockCount || undefined,
    },
    { href: '/topology', label: 'MCP Topology', icon: Network },
    { href: '/addons', label: 'Marketplace', icon: Store },
  ];

  const installedNav: NavItem[] = ADDON_CATALOG.filter((addon) =>
    installedAddonIds.includes(addon.id)
  ).map((addon) => ({
    href: addon.href,
    label: addon.sidebarLabel,
    icon: addon.icon,
    addonId: addon.id,
  }));

  const isActive = (href: string) => {
    const clean = pathname.replace(/\/+$/, '') || '/';
    return clean === href;
  };

  const openInSeparateWindow = (e: React.MouseEvent, href: string) => {
    e.preventDefault();
    e.stopPropagation();
    window.open(href, '_blank', 'noopener,noreferrer,width=1280,height=860');
  };

  const renderNavList = (items: NavItem[]) => (
    <ul className="space-y-1">
      {items.map((item) => {
        const Icon = item.icon;
        const active = isActive(item.href);
        return (
          <li key={item.href} className="group relative flex items-center">
            <Link
              href={item.href}
              onClick={() => setMobileNavOpen(false)}
              className={`flex flex-1 items-center justify-between rounded-xl px-3 py-2 ${
                item.addonId ? 'pr-14' : 'pr-8'
              } text-[13px] font-medium transition-all ${
                active
                  ? 'bg-[var(--bg-active-nav)] text-[var(--text-primary)] shadow-xs border border-[var(--border-hairline)]'
                  : 'text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] border border-transparent'
              }`}
            >
              <span className="flex items-center gap-2.5 min-w-0">
                <Icon
                  className={`h-4 w-4 shrink-0 ${
                    active ? 'text-[var(--text-primary)]' : 'text-[var(--text-muted)]'
                  }`}
                  strokeWidth={active ? 2 : 1.75}
                />
                <span className="truncate">{item.label}</span>
              </span>
              <span className="flex items-center gap-1.5">
                {item.alertDot && <span className="h-1.5 w-1.5 rounded-full bg-amber-500" />}
                {item.badge !== undefined && (
                  <span className="font-mono text-[11px] text-[var(--text-muted)] tabular-nums">
                    {item.badge}
                  </span>
                )}
              </span>
            </Link>
            {item.addonId && (
              <button
                type="button"
                onClick={() => {
                  const id = item.addonId;
                  if (!id) return;
                  removeAddon(id);
                  const clean = pathname.replace(/\/+$/, '') || '/';
                  if (clean === item.href) router.push('/addons');
                  setMobileNavOpen(false);
                }}
                title={`Remove ${item.label}`}
                aria-label={`Remove ${item.label}`}
                className="absolute right-7 rounded p-1 text-zinc-500 hover:bg-white/[0.08] hover:text-zinc-100 cursor-pointer"
              >
                <X className="h-3 w-3" />
              </button>
            )}
            <button
              type="button"
              onClick={(e) => openInSeparateWindow(e, item.href)}
              title={`Open ${item.label} in a new window`}
              aria-label={`Open ${item.label} in a new window`}
              className="absolute right-1.5 rounded-md p-1 text-[var(--text-muted)] opacity-0 group-hover:opacity-100 hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] transition-all cursor-pointer"
            >
              <ExternalLink className="h-3 w-3" />
            </button>
          </li>
        );
      })}
    </ul>
  );

  const sidebarContent = (
    <div className="flex h-full flex-col bg-[var(--bg-sidebar)] border-r border-[var(--border-hairline)]">
      {/* Brand */}
      <div className="flex items-center justify-between px-4 h-15 border-b border-[var(--border-hairline)]">
        <Link
          href="/"
          onClick={() => setMobileNavOpen(false)}
          className="flex items-center gap-2.5"
        >
          <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-[var(--accent-solid)] shadow-xs">
            <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none">
              <circle
                cx="12"
                cy="12"
                r="7.2"
                stroke="var(--accent-contrast)"
                strokeWidth="2.6"
              />
              <circle cx="12" cy="12" r="2.3" fill="#10B981" />
            </svg>
          </div>
          <span className="text-[16px] font-bold tracking-[-0.025em] text-[var(--text-primary)]">
            Torus
          </span>
        </Link>
        <button
          type="button"
          onClick={() => setMobileNavOpen(false)}
          className="lg:hidden rounded-lg p-1.5 text-[var(--text-muted)] hover:text-[var(--text-primary)]"
          aria-label="Close navigation"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {/* Navigation */}
      <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-5">
        <div>
          <div className="px-3 pb-1.5 text-[10px] font-semibold uppercase tracking-[0.08em] text-[var(--text-muted)]">
            Workspace
          </div>
          {renderNavList(workspaceNav)}
        </div>

        <div>
          <div className="px-3 pb-1.5 text-[10px] font-semibold uppercase tracking-[0.08em] text-[var(--text-muted)]">
            Commerce &amp; ERP
          </div>
          {renderNavList(erpNav)}
        </div>

        <div>
          <div className="px-3 pb-1.5 text-[10px] font-semibold uppercase tracking-[0.08em] text-[var(--text-muted)]">
            Supply &amp; System
          </div>
          {renderNavList(supplyNav)}
        </div>

        {installedNav.length > 0 && (
          <div>
            <div className="px-3 pb-1.5 text-[10px] font-semibold uppercase tracking-[0.08em] text-[var(--text-muted)]">
              Installed
            </div>
            {renderNavList(installedNav)}
          </div>
        )}
      </nav>

      {/* Bottom Controls */}
      <div className="border-t border-[var(--border-hairline)] p-3 space-y-2">
        {/* Persistent Light / Dark Theme Switcher */}
        <div
          className="grid grid-cols-2 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-elevated)] p-0.5"
          role="group"
          aria-label="Theme mode"
        >
          <button
            type="button"
            onClick={() => setTheme('light')}
            className={`flex items-center justify-center gap-1.5 rounded-lg py-1.5 text-[11px] font-medium transition-all cursor-pointer ${
              theme === 'light'
                ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-xs'
                : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
            }`}
          >
            <Sun className="h-3.5 w-3.5" />
            Light
          </button>
          <button
            type="button"
            onClick={() => setTheme('dark')}
            className={`flex items-center justify-center gap-1.5 rounded-lg py-1.5 text-[11px] font-medium transition-all cursor-pointer ${
              theme === 'dark'
                ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-xs'
                : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
            }`}
          >
            <Moon className="h-3.5 w-3.5" />
            Dark
          </button>
        </div>

        <button
          type="button"
          onClick={() => {
            setDrawerOpen((o) => !o);
            setMobileNavOpen(false);
          }}
          className="flex w-full items-center justify-between rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3 py-2 text-xs text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors cursor-pointer"
        >
          <span className="flex items-center gap-2">
            <Terminal className="h-3.5 w-3.5 text-[var(--text-muted)]" strokeWidth={1.75} />
            <span className="font-medium">MCP Trace</span>
          </span>
          <span className="flex items-center gap-1.5 font-mono text-[11px] tabular-nums text-[var(--text-muted)]">
            <span
              className={`h-1.5 w-1.5 rounded-full ${
                sseConnected ? 'bg-emerald-500' : 'bg-zinc-400'
              }`}
            />
            {traces.length}
          </span>
        </button>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => {
              setSettingsOpen(true);
              setMobileNavOpen(false);
            }}
            className="flex flex-1 items-center justify-center gap-1.5 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2.5 py-1.5 text-[11px] font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors cursor-pointer"
          >
            <Settings className="h-3.5 w-3.5" strokeWidth={1.75} />
            <span>{aiStatus.mode === 'live_ai' ? 'Live AI' : 'Settings'}</span>
          </button>

          <button
            type="button"
            disabled={busy}
            onClick={() => void handleResetDemo()}
            title="Reset Demo Data"
            className="flex items-center justify-center rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2.5 py-1.5 text-[11px] font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors cursor-pointer disabled:opacity-40"
          >
            <RotateCcw className="h-3.5 w-3.5" strokeWidth={1.75} />
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-[var(--bg-canvas)] text-[var(--text-primary)] flex">
      <aside className="hidden lg:block fixed inset-y-0 left-0 z-30 w-[236px]">
        {sidebarContent}
      </aside>

      {mobileNavOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-black/55 backdrop-blur-xs"
            onClick={() => setMobileNavOpen(false)}
          />
          <div className="relative z-10 w-[260px] max-w-[82vw]">{sidebarContent}</div>
        </div>
      )}

      <div className="flex-1 lg:pl-[236px] min-w-0 flex flex-col min-h-screen">
        <header className="lg:hidden sticky top-0 z-20 flex h-14 items-center justify-between border-b border-[var(--border-hairline)] bg-[var(--bg-canvas)]/90 px-4 backdrop-blur-md">
          <button
            type="button"
            onClick={() => setMobileNavOpen(true)}
            className="rounded-lg p-1.5 text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]"
            aria-label="Open menu"
          >
            <Menu className="h-5 w-5" />
          </button>
          <span className="text-sm font-bold tracking-tight text-[var(--text-primary)]">
            Torus
          </span>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={toggleTheme}
              aria-label="Toggle theme"
              className="rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-1.5 text-[var(--text-secondary)]"
            >
              {theme === 'dark' ? <Sun className="h-3.5 w-3.5" /> : <Moon className="h-3.5 w-3.5" />}
            </button>
            <button
              type="button"
              onClick={() => setDrawerOpen(true)}
              className="flex items-center gap-1.5 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2 py-1 font-mono text-[11px] text-[var(--text-secondary)]"
            >
              <span
                className={`h-1.5 w-1.5 rounded-full ${
                  sseConnected ? 'bg-emerald-500' : 'bg-zinc-400'
                }`}
              />
              MCP {traces.length}
            </button>
          </div>
        </header>

        <main className="flex-1 mx-auto w-full max-w-[1220px] px-4 sm:px-8 py-6 sm:py-8">
          {children}
        </main>
      </div>

      {toast && (
        <div className="torus-keep-dark fixed bottom-20 right-5 z-50 max-w-sm rounded-xl border px-4 py-2.5 text-xs shadow-2xl">
          {toast}
        </div>
      )}

      <ActionSpotlightModal />

      <FloatingAssistantWidget />

      <GlassBoxDrawer
        open={drawerOpen}
        connected={sseConnected}
        traces={traces}
        onClose={() => setDrawerOpen(false)}
      />

      <SettingsModal
        open={settingsOpen}
        aiStatus={aiStatus}
        onClose={() => setSettingsOpen(false)}
        onUpdated={updateAiStatus}
      />
    </div>
  );
}
