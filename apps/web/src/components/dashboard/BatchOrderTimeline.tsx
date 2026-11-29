'use client';

import React, { useMemo } from 'react';
import Link from 'next/link';
import type { SalesOrderRecord, SkuRecord } from '@torus/shared';
import { orderStatusLabel } from '@/lib/plain-labels';

export function BatchOrderTimeline({
  expiringTomorrow,
  salesOrders,
}: {
  expiringTomorrow: SkuRecord[];
  salesOrders: SalesOrderRecord[];
}) {
  const timelineRows = useMemo(() => {
    const rows: Array<{
      id: string;
      title: string;
      meta: string;
      pct: number;
      barStartPct: number;
      barWidthPct: number;
      pillLabel: string;
      dateRange: string;
      urgent: boolean;
    }> = [];

    for (const sku of expiringTomorrow.slice(0, 2)) {
      const batch = sku.batches.find((b) => (b.days_to_expiry ?? 99) <= 1) ?? sku.batches[0];
      const rem = batch?.qty_remaining ?? 0;
      const init = Math.max(1, batch?.qty_initial ?? rem);
      const soldPct = Math.min(98, Math.max(15, Math.round(((init - rem) / init) * 100)));
      rows.push({
        id: `exp-${sku.id}`,
        title: sku.name.split(' ').slice(0, 3).join(' '),
        meta: `${rem} ${sku.base_unit} left · ${batch?.batch_code || 'old stock'}`,
        pct: soldPct,
        barStartPct: 6,
        barWidthPct: 48,
        pillLabel: 'Sell this first',
        dateRange: `Expires ${batch?.expiry_date || 'tomorrow'}`,
        urgent: true,
      });
    }

    for (const so of salesOrders.slice(0, 2)) {
      const pct = so.status === 'invoiced' ? 95 : so.status === 'confirmed' ? 68 : 35;
      rows.push({
        id: `so-${so.id}`,
        title: so.customer_name,
        meta: `${so.order_number} · ₹${so.total_amount.toLocaleString('en-IN')}`,
        pct,
        barStartPct: so.status === 'invoiced' ? 22 : 38,
        barWidthPct: 44,
        pillLabel: `${so.items.length} ${so.items.length === 1 ? 'item' : 'items'} · ${orderStatusLabel(so.status)}`,
        dateRange: so.created_at.slice(0, 10),
        urgent: false,
      });
    }

    return rows.slice(0, 4);
  }, [expiringTomorrow, salesOrders]);

  return (
    <section className="torus-card lg:col-span-8 rounded-2xl p-5">
      <div className="flex items-center justify-between gap-3 pb-4 border-b border-[var(--border-hairline)]">
        <div>
          <h2 className="text-sm font-semibold text-[var(--text-primary)]">
            Stock &amp; orders
          </h2>
          <p className="mt-0.5 text-xs text-[var(--text-muted)]">
            See stock that expires soon, and open customer orders.
          </p>
        </div>
        <Link
          href="/sales"
          className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-elevated)] px-3 py-1.5 text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-colors"
        >
          View all
        </Link>
      </div>

      <div className="relative mt-4 space-y-3">
        <div className="hidden sm:grid grid-cols-12 text-[10px] font-mono uppercase tracking-wider text-[var(--text-muted)] pb-1">
          <div className="col-span-4">Product / customer</div>
          <div className="col-span-8 grid grid-cols-4 text-center">
            <span>Earlier</span>
            <span>Now</span>
            <span>Next week</span>
            <span>Later</span>
          </div>
        </div>

        {timelineRows.length === 0 ? (
          <div className="py-8 text-center text-xs text-[var(--text-muted)]">
            All stock is fresh, and there are no open orders.
          </div>
        ) : (
          timelineRows.map((row) => (
            <div
              key={row.id}
              className="grid grid-cols-1 sm:grid-cols-12 items-center gap-3 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-elevated)]/60 p-3"
            >
              <div className="sm:col-span-4 flex items-center justify-between gap-2 min-w-0">
                <div className="min-w-0">
                  <div className="text-xs font-semibold text-[var(--text-primary)] truncate">
                    {row.title}
                  </div>
                  <div className="text-[11px] text-[var(--text-muted)] truncate">{row.meta}</div>
                </div>
                <span className="font-mono text-[11px] font-semibold text-[var(--text-secondary)] tabular-nums shrink-0">
                  {row.pct}%
                </span>
              </div>

              <div className="sm:col-span-8 relative h-9 flex items-center">
                <div className="hidden sm:block absolute left-[42%] top-0 bottom-0 border-l border-dashed border-[var(--border-strong)]" />
                <div
                  className={`relative z-10 flex items-center justify-between gap-2 rounded-full border px-3 py-1.5 text-[11px] font-medium truncate ${
                    row.urgent
                      ? 'border-amber-500/35 bg-amber-500/12 text-amber-800 dark:text-amber-200'
                      : 'border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-2xs'
                  }`}
                  style={{
                    marginLeft: `${row.barStartPct}%`,
                    width: `min(100%, ${row.barWidthPct + 24}%)`,
                  }}
                >
                  <span className="truncate">{row.pillLabel}</span>
                  <span className="font-mono text-[10px] opacity-75 shrink-0">{row.dateRange}</span>
                </div>
              </div>
            </div>
          ))
        )}
      </div>
    </section>
  );
}
