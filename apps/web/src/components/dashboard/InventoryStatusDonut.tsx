'use client';

import React, { useMemo } from 'react';
import Link from 'next/link';
import { Package } from 'lucide-react';

interface InventoryStatusDonutProps {
  totalSkus: number;
  healthyCount: number;
  lowStockCount: number;
  expiringCount: number;
  slowMovingCount: number;
}

export function InventoryStatusDonut({
  totalSkus,
  healthyCount,
  lowStockCount,
  expiringCount,
  slowMovingCount,
}: InventoryStatusDonutProps) {
  const donutSegments = useMemo(() => {
    const total = Math.max(1, totalSkus);
    const items = [
      { label: 'In Stock', count: healthyCount, color: '#10B981' },
      { label: 'Low Stock', count: lowStockCount, color: '#F43F5E' },
      { label: 'Expiring Soon', count: expiringCount, color: '#F59E0B' },
      { label: 'Slow / Idle', count: slowMovingCount, color: '#A1A1AA' },
    ];
    let offset = 0;
    const circumference = 2 * Math.PI * 52;
    return items.map((item) => {
      const pct = Math.round((item.count / total) * 100);
      const dash = (item.count / total) * circumference;
      const seg = { ...item, pct, dash, offset, circumference };
      offset += dash;
      return seg;
    });
  }, [totalSkus, healthyCount, lowStockCount, expiringCount, slowMovingCount]);

  return (
    <section className="torus-card lg:col-span-4 rounded-2xl p-5 flex flex-col justify-between">
      <div>
        <div className="flex items-center gap-2">
          <Package className="h-4 w-4 text-[var(--text-secondary)]" />
          <h2 className="text-sm font-semibold text-[var(--text-primary)]">
            Inventory by Status
          </h2>
        </div>
        <p className="mt-0.5 text-xs text-[var(--text-muted)]">
          Live breakdown across all tracked SKUs &amp; batches.
        </p>
      </div>

      <div className="my-5 flex flex-col sm:flex-row lg:flex-col xl:flex-row items-center justify-between gap-5">
        <div className="relative h-36 w-36 shrink-0">
          <svg viewBox="0 0 132 132" className="h-full w-full -rotate-90">
            <circle
              cx="66"
              cy="66"
              r="52"
              fill="none"
              stroke="var(--chart-bar-muted)"
              strokeWidth="16"
            />
            {donutSegments.map((seg) => (
              <circle
                key={seg.label}
                cx="66"
                cy="66"
                r="52"
                fill="none"
                stroke={seg.color}
                strokeWidth="16"
                strokeDasharray={`${seg.dash} ${seg.circumference - seg.dash}`}
                strokeDashoffset={-seg.offset}
                strokeLinecap="butt"
              />
            ))}
          </svg>
          <div className="absolute inset-0 flex flex-col items-center justify-center">
            <span className="font-mono text-2xl font-bold text-[var(--text-primary)] tabular-nums">
              {totalSkus}
            </span>
            <span className="text-[11px] text-[var(--text-muted)]">SKUs</span>
          </div>
        </div>

        <div className="flex-1 w-full space-y-2.5 text-xs">
          {donutSegments.map((seg) => (
            <div key={seg.label} className="flex items-center justify-between gap-2">
              <span className="flex items-center gap-2 text-[var(--text-secondary)] min-w-0">
                <span
                  className="h-2.5 w-2.5 rounded-full shrink-0"
                  style={{ backgroundColor: seg.color }}
                />
                <span className="truncate">{seg.label}</span>
              </span>
              <span className="flex items-center gap-2 font-mono tabular-nums shrink-0">
                <span className="font-semibold text-[var(--text-primary)]">{seg.count}</span>
                <span className="w-8 text-right text-[11px] text-[var(--text-muted)]">
                  {seg.pct}%
                </span>
              </span>
            </div>
          ))}
        </div>
      </div>

      <Link
        href="/inventory"
        className="block rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-elevated)] py-2 text-center text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-colors"
      >
        Inspect All Batches →
      </Link>
    </section>
  );
}
