'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import { ArrowUpRight, Check, CheckCircle2, Plus, Store, Trash2 } from 'lucide-react';
import {
  ADDON_CATALOG,
  installAddon,
  removeAddon,
  useInstalledAddons,
} from '@/lib/addon-catalog';
import { useShop } from '@/components/ShopProvider';
import { enableBarcodePos } from '@/lib/api';

export default function AddonMarketplacePage() {
  const installed = useInstalledAddons();
  const { showToast, refreshDashboard } = useShop();
  const [selectedTag, setSelectedTag] = useState<string>('All');

  const tags = useMemo(() => {
    const uniq = Array.from(new Set(ADDON_CATALOG.map((a) => a.tag)));
    return ['All', ...uniq];
  }, []);

  const visibleAddons = useMemo(
    () =>
      selectedTag === 'All'
        ? ADDON_CATALOG
        : ADDON_CATALOG.filter((a) => a.tag === selectedTag),
    [selectedTag]
  );

  return (
    <div className="space-y-6 pb-16">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <div className="mb-1.5 inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.08em] text-[var(--text-muted)]">
            <Store className="h-3.5 w-3.5" />
            Torus Marketplace
          </div>
          <h1 className="text-2xl font-bold tracking-[-0.03em] text-[var(--text-primary)]">
            Shop Addons &amp; Automations
          </h1>
          <p className="mt-1 max-w-2xl text-xs sm:text-[13px] text-[var(--text-secondary)]">
            Install modular retail tools into your workspace. Every addon connects directly to your
            live inventory, GST billing, and MCP servers.
          </p>
        </div>

        <div className="torus-card inline-flex items-center gap-2 rounded-xl px-3.5 py-2 text-xs font-medium text-[var(--text-primary)] self-start sm:self-auto">
          <CheckCircle2 className="h-4 w-4 text-emerald-500" />
          <span>
            {installed.length} of {ADDON_CATALOG.length} installed
          </span>
        </div>
      </div>

      {/* Category Filter Pills */}
      <div className="flex flex-wrap items-center gap-1.5">
        {tags.map((tag) => (
          <button
            key={tag}
            type="button"
            onClick={() => setSelectedTag(tag)}
            className={`rounded-xl px-3.5 py-1.5 text-xs font-medium transition-all cursor-pointer ${
              selectedTag === tag
                ? 'torus-btn-primary shadow-xs'
                : 'torus-card text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
            }`}
          >
            {tag}
          </button>
        ))}
      </div>

      {/* Marketplace Cards */}
      <div className="grid gap-4 md:grid-cols-2">
        {visibleAddons.map((addon) => {
          const added = installed.includes(addon.id);
          const Icon = addon.icon;
          return (
            <article
              key={addon.id}
              className="torus-card flex flex-col justify-between rounded-2xl p-5 hover:border-[var(--border-strong)] transition-all"
            >
              <div className="space-y-4">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-start gap-3 min-w-0">
                    <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-elevated)] text-[var(--text-primary)]">
                      <Icon className="h-5 w-5" strokeWidth={1.8} />
                    </div>
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <h2 className="text-sm font-semibold text-[var(--text-primary)]">
                          {addon.name}
                        </h2>
                        {addon.badge && (
                          <span className="rounded-full bg-emerald-500/15 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-emerald-700 dark:text-emerald-300">
                            {addon.badge}
                          </span>
                        )}
                      </div>
                      <span className="mt-0.5 inline-block text-[11px] font-medium text-[var(--text-muted)]">
                        {addon.tag}
                      </span>
                    </div>
                  </div>

                  {added && (
                    <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-emerald-500/12 px-2.5 py-1 text-[10px] font-semibold text-emerald-700 dark:text-emerald-300">
                      <Check className="h-3 w-3" />
                      Installed
                    </span>
                  )}
                </div>

                <p className="text-xs leading-relaxed text-[var(--text-secondary)]">
                  {addon.summary}
                </p>

                <ul className="space-y-1.5 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-elevated)] p-3">
                  {addon.highlights.map((h) => (
                    <li
                      key={h}
                      className="flex items-center gap-2 text-[11px] text-[var(--text-secondary)]"
                    >
                      <span className="h-1.5 w-1.5 rounded-full bg-emerald-500 shrink-0" />
                      <span>{h}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="mt-5 pt-4 border-t border-[var(--border-hairline)] flex items-center justify-between gap-2">
                <Link
                  href={addon.href}
                  onClick={() => {
                    if (!added) {
                      installAddon(addon.id);
                      if (addon.id === 'scanner') {
                        void enableBarcodePos()
                          .then(() => refreshDashboard())
                          .catch(() => undefined);
                      }
                    }
                  }}
                  className="inline-flex items-center gap-1 text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors"
                >
                  Open {addon.sidebarLabel}
                  <ArrowUpRight className="h-3.5 w-3.5" />
                </Link>

                {added ? (
                  <button
                    type="button"
                    onClick={() => removeAddon(addon.id)}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-elevated)] px-3 py-1.5 text-xs font-medium text-[var(--text-secondary)] hover:text-rose-500 transition-colors cursor-pointer"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    Remove
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      installAddon(addon.id);
                      if (addon.id === 'scanner') {
                        void enableBarcodePos()
                          .then(() => refreshDashboard())
                          .catch((err) =>
                            showToast(err instanceof Error ? err.message : 'Could not assign barcodes')
                          );
                      }
                    }}
                    className="torus-btn-primary inline-flex items-center gap-1.5 rounded-xl px-3.5 py-1.5 text-xs font-semibold cursor-pointer"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    Add to Sidebar
                  </button>
                )}
              </div>
            </article>
          );
        })}
      </div>
    </div>
  );
}
