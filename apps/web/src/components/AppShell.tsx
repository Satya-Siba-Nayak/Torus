'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import {
  Activity,
  Boxes,
  Camera,
  Download,
  ExternalLink,
  FileScan,
  FileSpreadsheet,
  LayoutDashboard,
  Menu,
  MessageSquare,
  Moon,
  Network,
  ReceiptText,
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
import { TranslateButton, useLanguage } from '@/components/LanguageProvider';
import { SettingsModal } from '@/components/SettingsModal';
import { useShop } from '@/components/ShopProvider';
import { useTheme } from '@/components/ThemeProvider';
import { TorusMarkBadge } from '@/components/TorusLogo';
import { AddedStockConfirmModal, UniversalScannerModal } from '@/components/UniversalScannerModal';
import { ADDON_CATALOG, removeAddon, useInstalledAddons, type AddonId } from '@/lib/addon-catalog';

interface NavItem {
  href: string;
  label: string;
  icon: React.ComponentType<{ className?: string; strokeWidth?: number }>;
  badge?: string | number;
  alertDot?: boolean;
  addonId?: AddonId;
}

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname() || '/';
  const router = useRouter();
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const installedAddonIds = useInstalledAddons();
  const { theme, setTheme, toggleTheme } = useTheme();
  const { copy: navCopy } = useLanguage();
  const [installPrompt, setInstallPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [isInstalledPwa, setIsInstalledPwa] = useState(false);
  const [installModalOpen, setInstallModalOpen] = useState(false);

  const {
    dashboard,
    aiStatus,
    shopProfile,
    traces,
    sseConnected,
    drawerOpen,
    setDrawerOpen,
    settingsOpen,
    setSettingsOpen,
    settingsTab,
    openSettings,
    toast,
    showToast,
    updateAiStatus,
    openScanner,
    lastSyncedAt,
  } = useShop();

  // Dynamic Store Name at top-left (shows "{StoreName}" + subtle "by Torus" when a shop name is configured)
  const rawShopName = (shopProfile?.shopName || '').trim();
  const hasCustomStoreName =
    Boolean(rawShopName) &&
    rawShopName.toLowerCase() !== 'torus' &&
    rawShopName.toLowerCase() !== 'torus retail mart';
  const brandTitle = hasCustomStoreName ? rawShopName : 'Torus';
  const brandSubtitle = hasCustomStoreName ? navCopy.byTorus : navCopy.brandSubtitleDefault;

  useEffect(() => {
    if (typeof document !== 'undefined') {
      document.title = hasCustomStoreName ? `${rawShopName} — by Torus` : 'Torus — AI Retail OS';
    }
  }, [hasCustomStoreName, rawShopName]);

  // Capture PWA installability on desktop & mobile
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const standalone =
      window.matchMedia('(display-mode: standalone)').matches ||
      (window.navigator as unknown as { standalone?: boolean }).standalone === true;
    setIsInstalledPwa(standalone);

    const onBeforeInstall = (e: Event) => {
      e.preventDefault();
      setInstallPrompt(e as BeforeInstallPromptEvent);
    };
    const onInstalled = () => {
      setIsInstalledPwa(true);
      setInstallPrompt(null);
      showToast('App installed! You can now launch it from your desktop or home screen.');
    };

    window.addEventListener('beforeinstallprompt', onBeforeInstall);
    window.addEventListener('appinstalled', onInstalled);
    return () => {
      window.removeEventListener('beforeinstallprompt', onBeforeInstall);
      window.removeEventListener('appinstalled', onInstalled);
    };
  }, [showToast]);

  const handleInstallPwa = async () => {
    if (!installPrompt) return;
    try {
      await installPrompt.prompt();
      const choice = await installPrompt.userChoice;
      if (choice.outcome === 'accepted') {
        setInstallPrompt(null);
        setInstallModalOpen(false);
      }
    } catch {
      // ignore dismissed prompt
    }
  };

  const skus = dashboard?.skus ?? [];
  const customers = dashboard?.customers ?? [];
  const expiringCount = skus.filter((s) => s.has_expiring_tomorrow).length;
  const lowStockCount = skus.filter((s) => s.is_low_stock).length;

  const ordersCount = dashboard?.salesOrders?.length ?? 0;
  const unpaidInvoices =
    dashboard?.invoices?.filter((i) => i.status !== 'paid').length ?? 0;

  const workspaceNav: NavItem[] = [
    { href: '/', label: navCopy.navOverview, icon: LayoutDashboard },
    { href: '/assistant', label: navCopy.navAssistant, icon: MessageSquare },
  ];

  const erpNav: NavItem[] = [
    {
      href: '/inventory',
      label: navCopy.navInventory,
      icon: Boxes,
      badge: skus.length || undefined,
      alertDot: expiringCount > 0,
    },
    {
      href: '/crm',
      label: navCopy.navCrm,
      icon: Users,
      badge: customers.length || undefined,
    },
    {
      href: '/sales',
      label: navCopy.navSales,
      icon: ShoppingBag,
      badge: ordersCount || undefined,
    },
    {
      href: '/invoicing',
      label: navCopy.navInvoicing,
      icon: FileSpreadsheet,
      badge: unpaidInvoices || undefined,
      alertDot: unpaidInvoices > 0,
    },
    { href: '/ledger', label: navCopy.navTransactions, icon: ReceiptText },
  ];

  const supplyNav: NavItem[] = [
    { href: '/bills', label: navCopy.navBillScanner, icon: FileScan },
    {
      href: '/restock',
      label: navCopy.navSuppliers,
      icon: Truck,
      badge: lowStockCount || undefined,
    },
    { href: '/addons', label: navCopy.navMarketplace, icon: Store },
  ];

  const rawInstalledNav: NavItem[] = ADDON_CATALOG.filter((addon) =>
    installedAddonIds.includes(addon.id)
  ).map((addon) => ({
    href: addon.href,
    label: addon.sidebarLabel,
    icon: addon.icon,
    addonId: addon.id,
  }));

  // Guard against any duplicate navigation entries across sidebar sections (e.g. Suppliers)
  const seenNavHrefs = new Set<string>();
  const dedupeNavItems = (items: NavItem[]): NavItem[] =>
    items.filter((item) => {
      const normalizedHref = item.href.replace(/\/+$/, '') || '/';
      if (seenNavHrefs.has(normalizedHref)) return false;
      seenNavHrefs.add(normalizedHref);
      return true;
    });

  const uniqueWorkspaceNav = dedupeNavItems(workspaceNav);
  const uniqueErpNav = dedupeNavItems(erpNav);
  const uniqueSupplyNav = dedupeNavItems(supplyNav);
  const installedNav = dedupeNavItems(rawInstalledNav);

  const isActive = (href: string) => {
    const clean = pathname.replace(/\/+$/, '') || '/';
    return clean === href;
  };

  const openInSeparateTab = (e: React.MouseEvent, href: string) => {
    e.preventDefault();
    e.stopPropagation();
    window.open(href, '_blank', 'noopener,noreferrer');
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
                className="absolute right-7 rounded p-1 text-[var(--text-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] cursor-pointer"
              >
                <X className="h-3 w-3" />
              </button>
            )}
            <button
              type="button"
              onClick={(e) => openInSeparateTab(e, item.href)}
              title={`Open ${item.label} in a new tab`}
              aria-label={`Open ${item.label} in a new tab`}
              className="absolute right-1.5 rounded-md p-1 text-[var(--text-muted)] opacity-0 group-hover:opacity-100 hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] transition-all cursor-pointer"
            >
              <ExternalLink className="h-3 w-3" />
            </button>
          </li>
        );
      })}
    </ul>
  );

  const renderSidebarContent = (variant: 'desktop' | 'mobile') => (
    <div className="flex h-full flex-col bg-[var(--bg-sidebar)] border-r border-[var(--border-hairline)]">
      {/* Dynamic Store Brand + Translate Button */}
      <div className="flex items-center justify-between gap-2 px-4 min-h-[60px] py-2.5 border-b border-[var(--border-hairline)]">
        <Link
          href="/"
          onClick={() => setMobileNavOpen(false)}
          className="flex items-center gap-2.5 min-w-0 flex-1"
        >
          <TorusMarkBadge size="sm" />
          <div className="min-w-0 leading-tight">
            <div className="text-[14px] font-bold tracking-[-0.025em] text-[var(--text-primary)] truncate">
              {brandTitle}
            </div>
            <div className="text-[10px] font-medium text-[var(--text-muted)] truncate">
              {brandSubtitle}
            </div>
          </div>
        </Link>
        <div className="flex items-center gap-1 shrink-0">
          <TranslateButton compact />
          <button
            type="button"
            onClick={() => setMobileNavOpen(false)}
            className="lg:hidden rounded-lg p-1.5 text-[var(--text-muted)] hover:text-[var(--text-primary)]"
            aria-label="Close navigation"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Navigation */}
      <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-5">
        <div>
          <div className="px-3 pb-1.5 text-[10px] font-semibold uppercase tracking-[0.08em] text-[var(--text-muted)]">
            {navCopy.sectionWorkspace}
          </div>
          {renderNavList(uniqueWorkspaceNav)}
        </div>

        <div>
          <div className="px-3 pb-1.5 text-[10px] font-semibold uppercase tracking-[0.08em] text-[var(--text-muted)]">
            {navCopy.sectionErp}
          </div>
          {renderNavList(uniqueErpNav)}
        </div>

        <div>
          <div className="px-3 pb-1.5 text-[10px] font-semibold uppercase tracking-[0.08em] text-[var(--text-muted)]">
            {navCopy.sectionSupply}
          </div>
          {renderNavList(uniqueSupplyNav)}
        </div>

        {installedNav.length > 0 && (
          <div>
            <div className="px-3 pb-1.5 text-[10px] font-semibold uppercase tracking-[0.08em] text-[var(--text-muted)]">
              {navCopy.sectionInstalled}
            </div>
            {renderNavList(installedNav)}
          </div>
        )}
      </nav>

      {/* Bottom Controls */}
      {variant === 'desktop' ? (
        <div className="border-t border-[var(--border-hairline)] p-3 space-y-2" data-testid="desktop-sidebar-bottom">
          {/* Split Pill Row 1: [Install App | Theme] */}
          <div
            className="grid grid-cols-2 divide-x divide-[var(--border-hairline)] rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-elevated)] p-0.5"
            role="group"
            aria-label={`${navCopy.installApp} & ${navCopy.themeLabel}`}
          >
            <button
              type="button"
              onClick={() => {
                if (!isInstalledPwa) setInstallModalOpen(true);
              }}
              disabled={isInstalledPwa}
              title={isInstalledPwa ? navCopy.installedApp : navCopy.installApp}
              className="flex min-w-0 items-center justify-center gap-1.5 rounded-l-[10px] px-2 py-1.5 text-[11px] font-medium text-[var(--text-secondary)] hover:bg-[var(--bg-surface)] hover:text-[var(--text-primary)] disabled:opacity-60 disabled:cursor-default transition-all cursor-pointer"
            >
              <Download className="h-3.5 w-3.5 shrink-0 text-emerald-500" strokeWidth={1.75} />
              <span className="truncate">
                {isInstalledPwa ? navCopy.installedApp : navCopy.installApp}
              </span>
            </button>
            <button
              type="button"
              onClick={toggleTheme}
              aria-label={navCopy.themeLabel}
              title={theme === 'dark' ? navCopy.themeDark : navCopy.themeLight}
              className="flex min-w-0 items-center justify-center gap-1.5 rounded-r-[10px] px-2 py-1.5 text-[11px] font-medium text-[var(--text-secondary)] hover:bg-[var(--bg-surface)] hover:text-[var(--text-primary)] transition-all cursor-pointer"
            >
              {theme === 'dark' ? (
                <Moon className="h-3.5 w-3.5 shrink-0 text-emerald-500" strokeWidth={1.75} />
              ) : (
                <Sun className="h-3.5 w-3.5 shrink-0 text-amber-500" strokeWidth={1.75} />
              )}
              <span className="truncate">{navCopy.themeLabel}</span>
            </button>
          </div>

          {/* Split Pill Row 2: [Settings | MCP Trace | MCP Topology] */}
          <div
            className="grid grid-cols-3 divide-x divide-[var(--border-hairline)] rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-0.5"
            role="group"
            aria-label={`${navCopy.settings}, ${navCopy.mcpTrace} & ${navCopy.navMcpTopology}`}
          >
            <button
              type="button"
              onClick={() => openSettings('shop')}
              aria-label={navCopy.settings}
              title={aiStatus.mode === 'live_ai' ? navCopy.settingsAi : navCopy.settings}
              className="flex min-w-0 items-center justify-center gap-1 rounded-l-[10px] px-1.5 py-1.5 text-[10.5px] font-medium text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] transition-colors cursor-pointer"
            >
              <Settings className="h-3.5 w-3.5 shrink-0" strokeWidth={1.75} />
              <span className="truncate">
                {aiStatus.mode === 'live_ai' ? navCopy.settingsAi : navCopy.settings}
              </span>
            </button>
            <button
              type="button"
              onClick={() => setDrawerOpen((o) => !o)}
              aria-label={navCopy.mcpTrace}
              title={navCopy.mcpTrace}
              className="flex min-w-0 items-center justify-center gap-1 px-1.5 py-1.5 text-[10.5px] font-medium text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] transition-colors cursor-pointer"
            >
              <Terminal className="h-3.5 w-3.5 shrink-0 text-[var(--text-muted)]" strokeWidth={1.75} />
              <span className="truncate">{navCopy.mcpTraceShort}</span>
              <span className="inline-flex shrink-0 items-center gap-0.5 font-mono text-[9.5px] tabular-nums text-[var(--text-muted)]">
                <span
                  className={`h-1.5 w-1.5 rounded-full ${
                    sseConnected ? 'bg-emerald-500' : 'bg-zinc-400'
                  }`}
                />
                {traces.length}
              </span>
            </button>
            <Link
              href="/settings/mcp-topology"
              aria-label={navCopy.navMcpTopology}
              title={navCopy.navMcpTopology}
              className={`flex min-w-0 items-center justify-center gap-1 rounded-r-[10px] px-1.5 py-1.5 text-[10.5px] font-medium transition-colors ${
                isActive('/settings/mcp-topology')
                  ? 'bg-[var(--bg-active-nav)] text-[var(--text-primary)]'
                  : 'text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]'
              }`}
            >
              <Network className="h-3.5 w-3.5 shrink-0 text-[var(--text-muted)]" strokeWidth={1.75} />
              <span className="truncate">{navCopy.mcpTopologyShort}</span>
            </Link>
          </div>
        </div>
      ) : (
        <div className="border-t border-[var(--border-hairline)] p-3 space-y-2">
          {/* Discreet PWA Install Trigger (opens Hackathon PWA Notice Modal) */}
          {!isInstalledPwa && (
            <button
              type="button"
              onClick={() => {
                setMobileNavOpen(false);
                setInstallModalOpen(true);
              }}
              className="flex w-full items-center justify-between rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-elevated)] px-3 py-1.5 text-[11px] font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors cursor-pointer"
            >
              <span className="flex items-center gap-1.5">
                <Download className="h-3.5 w-3.5 text-emerald-500" />
                <span>Install App</span>
              </span>
              <span className="font-mono text-[10px] text-[var(--text-muted)]">PWA</span>
            </button>
          )}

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

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => {
                setDrawerOpen((o) => !o);
                setMobileNavOpen(false);
              }}
              className="flex flex-1 items-center justify-between rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2.5 py-2 text-xs text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors cursor-pointer"
            >
              <span className="flex items-center gap-1.5 min-w-0">
                <Terminal className="h-3.5 w-3.5 shrink-0 text-[var(--text-muted)]" strokeWidth={1.75} />
                <span className="font-medium truncate">{navCopy.mcpTrace}</span>
              </span>
              <span className="flex items-center gap-1 font-mono text-[11px] tabular-nums text-[var(--text-muted)]">
                <span
                  className={`h-1.5 w-1.5 rounded-full ${
                    sseConnected ? 'bg-emerald-500' : 'bg-zinc-400'
                  }`}
                />
                {traces.length}
              </span>
            </button>
            <Link
              href="/settings/mcp-topology"
              onClick={() => setMobileNavOpen(false)}
              title={navCopy.navMcpTopology}
              className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2.5 py-2 text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors shrink-0"
            >
              <Network className="h-3.5 w-3.5 text-[var(--text-muted)]" strokeWidth={1.75} />
              <span>{navCopy.mcpTopologyShort}</span>
            </Link>
          </div>

          <div className="flex items-center justify-between px-1 text-[10px] text-[var(--text-muted)]">
            <span className="inline-flex items-center gap-1.5">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
              Live multi-device sync
            </span>
            <span className="font-mono">
              {lastSyncedAt ? 'Synced' : 'Connecting'}
            </span>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => {
                openSettings('shop');
                setMobileNavOpen(false);
              }}
              className="flex flex-1 items-center justify-center gap-1.5 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2.5 py-1.5 text-[11px] font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors cursor-pointer"
            >
              <Settings className="h-3.5 w-3.5" strokeWidth={1.75} />
              <span>{aiStatus.mode === 'live_ai' ? 'Settings · AI' : 'Settings'}</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );

  return (
    <div className="min-h-screen bg-[var(--bg-canvas)] text-[var(--text-primary)] flex">
      <aside className="hidden lg:block fixed inset-y-0 left-0 z-30 w-[236px]">
        {renderSidebarContent('desktop')}
      </aside>

      {mobileNavOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-black/55 backdrop-blur-xs"
            onClick={() => setMobileNavOpen(false)}
          />
          <div className="relative z-10 w-[260px] max-w-[82vw]">{renderSidebarContent('mobile')}</div>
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
          <div className="flex items-center gap-1.5 min-w-0 px-1">
            <Link href="/" className="flex items-center justify-center gap-2 min-w-0">
              <TorusMarkBadge size="sm" />
              <div className="text-left leading-tight min-w-0">
                <div className="text-sm font-bold tracking-tight text-[var(--text-primary)] truncate">
                  {brandTitle}
                </div>
                {hasCustomStoreName && (
                  <div className="text-[9px] font-medium text-[var(--text-muted)]">
                    {navCopy.byTorus}
                  </div>
                )}
              </div>
            </Link>
            <TranslateButton compact />
          </div>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => openScanner('inventory')}
              aria-label="Scan bill or product with camera"
              title="Camera OCR Scanner"
              className="inline-flex items-center gap-1 rounded-lg bg-emerald-500 px-2.5 py-1.5 text-[11px] font-semibold text-white shadow-xs cursor-pointer"
            >
              <Camera className="h-3.5 w-3.5" />
              <span>Scan</span>
            </button>
            {!isInstalledPwa && (
              <button
                type="button"
                onClick={() => setInstallModalOpen(true)}
                aria-label="Install app"
                title="Install PWA"
                className="rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-1.5 text-[var(--text-secondary)] cursor-pointer"
              >
                <Download className="h-3.5 w-3.5" />
              </button>
            )}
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
              aria-label="Open live activity trace"
              title="Live Activity Trace"
              className="flex items-center gap-1 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-1.5 text-[var(--text-secondary)] cursor-pointer"
            >
              <Activity className="h-3.5 w-3.5" />
              {traces.length > 0 && (
                <span className="font-mono text-[10px] font-semibold text-emerald-500 tabular-nums">
                  {traces.length}
                </span>
              )}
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

      <UniversalScannerModal />

      <AddedStockConfirmModal />

      <FloatingAssistantWidget />

      <GlassBoxDrawer
        open={drawerOpen}
        connected={sseConnected}
        traces={traces}
        onClose={() => setDrawerOpen(false)}
      />

      <SettingsModal
        open={settingsOpen}
        initialTab={settingsTab}
        aiStatus={aiStatus}
        onClose={() => setSettingsOpen(false)}
        onUpdated={updateAiStatus}
      />

      {/* Discreet Hackathon PWA Install Modal */}
      {installModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs"
          onClick={() => setInstallModalOpen(false)}
        >
          <div
            className="torus-card w-full max-w-sm rounded-2xl p-5 shadow-2xl space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[var(--accent-solid)]">
                  <Download className="h-4 w-4 text-[var(--accent-contrast)]" />
                </div>
                <div>
                  <h2 className="text-sm font-semibold text-[var(--text-primary)]">
                    Install {brandTitle}
                  </h2>
                  <p className="text-[11px] text-[var(--text-muted)]">
                    Progressive Web App · Desktop &amp; Mobile
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setInstallModalOpen(false)}
                className="rounded-lg p-1 text-[var(--text-muted)] hover:bg-[var(--bg-hover)] cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="rounded-xl border border-emerald-500/25 bg-emerald-500/[0.06] p-3 text-xs leading-relaxed text-[var(--text-secondary)]">
              Install Torus OS on your phone or desktop as a fast{' '}
              <strong className="text-[var(--text-primary)]">Progressive Web App (PWA)</strong> for
              one-tap home-screen launch, full-screen POS billing, and smooth camera &amp; voice
              workflows.
            </div>

            {installPrompt ? (
              <div className="flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setInstallModalOpen(false)}
                  className="rounded-xl border border-[var(--border-hairline)] px-3 py-2 text-xs text-[var(--text-secondary)] cursor-pointer"
                >
                  Not now
                </button>
                <button
                  type="button"
                  onClick={() => void handleInstallPwa()}
                  className="torus-btn-primary inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-semibold cursor-pointer"
                >
                  <Download className="h-3.5 w-3.5" />
                  Install PWA
                </button>
              </div>
            ) : (
              <div className="space-y-2.5">
                <p className="text-[11px] leading-relaxed text-[var(--text-muted)]">
                  To install from this browser, open your browser menu (<strong>Share</strong> on
                  iOS Safari or <strong>⋮</strong> on Android / Chrome) and tap{' '}
                  <strong className="text-[var(--text-primary)]">Add to Home Screen</strong> or{' '}
                  <strong className="text-[var(--text-primary)]">Install App</strong>.
                </p>
                <div className="flex justify-end">
                  <button
                    type="button"
                    onClick={() => setInstallModalOpen(false)}
                    className="torus-btn-primary rounded-xl px-4 py-2 text-xs font-semibold cursor-pointer"
                  >
                    Got it
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
