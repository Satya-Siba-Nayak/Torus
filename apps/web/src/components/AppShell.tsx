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
  Network,
  ReceiptText,
  RotateCcw,
  Settings,
  ShoppingBag,
  Store,
  Terminal,
  Truck,
  Users,
  X,
} from 'lucide-react';
import { FloatingAssistantWidget } from '@/components/FloatingAssistantWidget';
import { GlassBoxDrawer } from '@/components/GlassBoxDrawer';
import { SettingsModal } from '@/components/SettingsModal';
import { useShop } from '@/components/ShopProvider';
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

  const dealsCount = dashboard?.deals?.length ?? 0;
  const ordersCount = dashboard?.salesOrders?.length ?? 0;
  const unpaidInvoices =
    dashboard?.invoices?.filter((i) => i.status !== 'paid').length ?? 0;

  const workspaceNav: NavItem[] = [
    { href: '/', label: 'Dashboard', icon: LayoutDashboard },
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
      badge: dealsCount || customers.length || undefined,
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
    <ul className="space-y-0.5">
      {items.map((item) => {
        const Icon = item.icon;
        const active = isActive(item.href);
        return (
          <li key={item.href} className="group relative flex items-center">
            <Link
              href={item.href}
              onClick={() => setMobileNavOpen(false)}
              className={`flex flex-1 items-center justify-between rounded-lg px-2.5 py-2 ${
                item.addonId ? 'pr-14' : 'pr-8'
              } text-[13px] font-medium transition-colors ${
                active
                  ? 'bg-white/[0.08] text-zinc-50'
                  : 'text-zinc-400 hover:bg-white/[0.04] hover:text-zinc-200'
              }`}
            >
              <span className="flex items-center gap-2.5 min-w-0">
                <Icon
                  className={`h-4 w-4 shrink-0 ${
                    active ? 'text-zinc-100' : 'text-zinc-500 group-hover:text-zinc-300'
                  }`}
                  strokeWidth={1.75}
                />
                <span className="truncate">{item.label}</span>
              </span>
              <span className="flex items-center gap-1.5">
                {item.alertDot && <span className="h-1.5 w-1.5 rounded-full bg-amber-400" />}
                {item.badge !== undefined && (
                  <span className="font-mono text-[11px] text-zinc-500 tabular-nums">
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
              className="absolute right-1.5 rounded p-1 text-zinc-600 opacity-0 group-hover:opacity-100 hover:bg-white/[0.08] hover:text-zinc-200 transition-all cursor-pointer"
            >
              <ExternalLink className="h-3 w-3" />
            </button>
          </li>
        );
      })}
    </ul>
  );

  const sidebarContent = (
    <div className="flex h-full flex-col bg-[#0E0E11] border-r border-white/[0.06]">
      {/* Brand */}
      <div className="flex items-center justify-between px-4 h-14 border-b border-white/[0.06]">
        <Link
          href="/"
          onClick={() => setMobileNavOpen(false)}
          className="flex items-center gap-2.5"
        >
          <div className="flex h-7 w-7 items-center justify-center rounded-lg border border-white/[0.12] bg-[#16161B]">
            <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none">
              <circle cx="12" cy="12" r="7.5" stroke="#F4F4F5" strokeWidth="2.6" />
              <circle cx="12" cy="12" r="2.2" fill="#10B981" />
            </svg>
          </div>
          <span className="text-[15px] font-semibold tracking-[-0.02em] text-zinc-100">
            Torus
          </span>
        </Link>
        <button
          type="button"
          onClick={() => setMobileNavOpen(false)}
          className="lg:hidden rounded-md p-1 text-zinc-400 hover:text-zinc-100"
          aria-label="Close navigation"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {/* Navigation */}
      <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-5">
        <div>
          <div className="px-2.5 pb-1.5 text-[10px] font-semibold uppercase tracking-[0.08em] text-zinc-500">
            Workspace
          </div>
          {renderNavList(workspaceNav)}
        </div>

        <div>
          <div className="px-2.5 pb-1.5 text-[10px] font-semibold uppercase tracking-[0.08em] text-zinc-500">
            Commerce &amp; ERP
          </div>
          {renderNavList(erpNav)}
        </div>

        <div>
          <div className="px-2.5 pb-1.5 text-[10px] font-semibold uppercase tracking-[0.08em] text-zinc-500">
            Supply &amp; System
          </div>
          {renderNavList(supplyNav)}
        </div>

        {installedNav.length > 0 && (
          <div>
            <div className="px-2.5 pb-1.5 text-[10px] font-semibold uppercase tracking-[0.08em] text-zinc-500">
              Installed
            </div>
            {renderNavList(installedNav)}
          </div>
        )}
      </nav>

      {/* Bottom Controls */}
      <div className="border-t border-white/[0.06] p-3 space-y-2">
        <button
          type="button"
          onClick={() => {
            setDrawerOpen((o) => !o);
            setMobileNavOpen(false);
          }}
          className="flex w-full items-center justify-between rounded-lg border border-white/[0.07] bg-[#141419] px-2.5 py-2 text-xs text-zinc-300 hover:bg-[#191920] transition-colors cursor-pointer"
        >
          <span className="flex items-center gap-2">
            <Terminal className="h-3.5 w-3.5 text-zinc-400" strokeWidth={1.75} />
            <span className="font-medium">MCP Trace</span>
          </span>
          <span className="flex items-center gap-1.5 font-mono text-[11px] tabular-nums text-zinc-400">
            <span
              className={`h-1.5 w-1.5 rounded-full ${
                sseConnected ? 'bg-emerald-400' : 'bg-zinc-600'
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
            className="flex flex-1 items-center justify-center gap-1.5 rounded-lg border border-white/[0.07] bg-transparent px-2.5 py-1.5 text-[11px] font-medium text-zinc-400 hover:bg-white/[0.04] hover:text-zinc-200 transition-colors cursor-pointer"
          >
            <Settings className="h-3.5 w-3.5" strokeWidth={1.75} />
            <span>{aiStatus.mode === 'live_ai' ? 'Live AI' : 'Settings'}</span>
          </button>

          <button
            type="button"
            disabled={busy}
            onClick={() => void handleResetDemo()}
            title="Reset Demo Data"
            className="flex items-center justify-center rounded-lg border border-white/[0.07] bg-transparent px-2.5 py-1.5 text-[11px] font-medium text-zinc-400 hover:bg-white/[0.04] hover:text-zinc-200 transition-colors cursor-pointer disabled:opacity-40"
          >
            <RotateCcw className="h-3.5 w-3.5" strokeWidth={1.75} />
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-[#0A0A0C] text-zinc-100 flex">
      <aside className="hidden lg:block fixed inset-y-0 left-0 z-30 w-[228px]">
        {sidebarContent}
      </aside>

      {mobileNavOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-black/70 backdrop-blur-xs"
            onClick={() => setMobileNavOpen(false)}
          />
          <div className="relative z-10 w-[252px] max-w-[82vw]">{sidebarContent}</div>
        </div>
      )}

      <div className="flex-1 lg:pl-[228px] min-w-0 flex flex-col min-h-screen">
        <header className="lg:hidden sticky top-0 z-20 flex h-13 items-center justify-between border-b border-white/[0.06] bg-[#0A0A0C]/90 px-4 backdrop-blur-md">
          <button
            type="button"
            onClick={() => setMobileNavOpen(true)}
            className="rounded-md p-1.5 text-zinc-300 hover:bg-white/[0.06]"
            aria-label="Open menu"
          >
            <Menu className="h-5 w-5" />
          </button>
          <span className="text-sm font-semibold tracking-tight text-zinc-100">Torus</span>
          <button
            type="button"
            onClick={() => setDrawerOpen(true)}
            className="flex items-center gap-1.5 rounded-md border border-white/[0.08] px-2 py-1 font-mono text-[11px] text-zinc-300"
          >
            <span
              className={`h-1.5 w-1.5 rounded-full ${
                sseConnected ? 'bg-emerald-400' : 'bg-zinc-600'
              }`}
            />
            MCP {traces.length}
          </button>
        </header>

        <main className="flex-1 mx-auto w-full max-w-[1180px] px-4 sm:px-8 py-6 sm:py-8">
          {children}
        </main>
      </div>

      {toast && (
        <div className="fixed bottom-20 right-5 z-50 max-w-sm rounded-lg border border-white/[0.1] bg-[#17171C] px-4 py-2.5 text-xs text-zinc-200 shadow-2xl shadow-black/60">
          {toast}
        </div>
      )}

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
