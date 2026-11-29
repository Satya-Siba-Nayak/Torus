'use client';

import React from 'react';
import Link from 'next/link';
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  IndianRupee,
  TrendingDown,
  TrendingUp,
} from 'lucide-react';

function MiniBarcodeSparkline({ ratio, bars = 12 }: { ratio: number; bars?: number }) {
  const filled = ratio <= 0 ? 0 : Math.max(1, Math.min(bars, Math.round(ratio * bars)));
  return (
    <div className="flex shrink-0 items-end gap-[2.5px] h-7" aria-hidden="true">
      {Array.from({ length: bars }).map((_, idx) => (
        <span
          key={idx}
          className={`w-[2.5px] rounded-full transition-all ${
            idx < filled
              ? 'bg-[var(--text-primary)] opacity-85'
              : 'bg-[var(--text-muted)] opacity-25'
          }`}
          style={{ height: `${idx % 3 === 0 ? 100 : idx % 2 === 0 ? 82 : 68}%` }}
        />
      ))}
    </div>
  );
}

interface KpiStripProps {
  salesTotal: number;
  salesCount: number;
  receivables: number;
  customersCount: number;
  creditUtilRatio: number;
  expiringCount: number;
  expiryValueAtRisk: number;
  lowStockCount: number;
  slowMovingCount: number;
  totalSkus: number;
}

export function KpiStrip({
  salesTotal,
  salesCount,
  receivables,
  customersCount,
  creditUtilRatio,
  expiringCount,
  expiryValueAtRisk,
  lowStockCount,
  slowMovingCount,
  totalSkus,
}: KpiStripProps) {
  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
      <Link
        href="/ledger"
        className="torus-card group flex flex-col justify-between rounded-2xl p-5 hover:border-[var(--border-strong)] transition-all"
      >
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-medium text-[var(--text-secondary)]">
            Recorded Sales
          </span>
          <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[var(--bg-elevated)] text-[var(--text-secondary)]">
            <IndianRupee className="h-3.5 w-3.5" />
          </span>
        </div>
        <div className="mt-4 flex items-end justify-between gap-3">
          <div className="min-w-0 flex-1">
            <div className="font-mono text-2xl font-bold leading-none tracking-tight text-[var(--text-primary)] tabular-nums">
              ₹{Math.round(salesTotal).toLocaleString('en-IN')}
            </div>
            <div className="mt-2 flex items-center gap-1.5 whitespace-nowrap text-[11px] leading-4 text-[var(--text-muted)]">
              <TrendingUp className="h-3 w-3 shrink-0 text-emerald-600 dark:text-emerald-400" />
              <span className="font-medium text-emerald-700 dark:text-emerald-400">
                {salesCount} {salesCount === 1 ? 'bill' : 'bills'}
              </span>
              <span className="truncate">live DB</span>
            </div>
          </div>
          <MiniBarcodeSparkline ratio={salesCount > 0 ? Math.min(1, Math.max(0.2, salesCount / 16)) : 0} />
        </div>
      </Link>

      <Link
        href="/crm"
        className="torus-card group flex flex-col justify-between rounded-2xl p-5 hover:border-[var(--border-strong)] transition-all"
      >
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-medium text-[var(--text-secondary)]">Receivables</span>
          <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[var(--bg-elevated)] text-[var(--text-secondary)]">
            <CheckCircle2 className="h-3.5 w-3.5" />
          </span>
        </div>
        <div className="mt-4 flex items-end justify-between gap-3">
          <div className="min-w-0 flex-1">
            <div className="font-mono text-2xl font-bold leading-none tracking-tight text-[var(--text-primary)] tabular-nums">
              ₹{Math.round(receivables).toLocaleString('en-IN')}
            </div>
            <div className="mt-2 flex items-center gap-1.5 whitespace-nowrap text-[11px] leading-4 text-[var(--text-muted)]">
              <span className="font-medium text-[var(--text-primary)]">{customersCount}</span>
              <span className="truncate">customer accounts</span>
            </div>
          </div>
          <MiniBarcodeSparkline ratio={receivables > 0 ? Math.max(0.15, creditUtilRatio) : 0} />
        </div>
      </Link>

      <Link
        href="/inventory"
        className="torus-card group flex flex-col justify-between rounded-2xl p-5 hover:border-[var(--border-strong)] transition-all"
      >
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-medium text-[var(--text-secondary)]">Expiring Soon</span>
          <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-amber-500/12 text-amber-600 dark:text-amber-400">
            <Clock className="h-3.5 w-3.5" />
          </span>
        </div>
        <div className="mt-4 flex items-end justify-between gap-3">
          <div className="min-w-0 flex-1">
            <div className="font-mono text-2xl font-bold leading-none tracking-tight text-[var(--text-primary)] tabular-nums">
              {expiringCount}
            </div>
            <div className="mt-2 flex items-center gap-1.5 whitespace-nowrap text-[11px] leading-4 text-[var(--text-muted)]">
              <span className="font-mono font-medium text-amber-700 dark:text-amber-400">
                ₹{expiryValueAtRisk.toLocaleString('en-IN')}
              </span>
              <span className="truncate">at risk tomorrow</span>
            </div>
          </div>
          <MiniBarcodeSparkline
            ratio={Math.min(1, expiringCount / Math.max(1, totalSkus / 2))}
          />
        </div>
      </Link>

      <Link
        href="/restock"
        className="torus-card group flex flex-col justify-between rounded-2xl p-5 hover:border-[var(--border-strong)] transition-all"
      >
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-medium text-[var(--text-secondary)]">Low Stock</span>
          <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-rose-500/12 text-rose-600 dark:text-rose-400">
            <AlertTriangle className="h-3.5 w-3.5" />
          </span>
        </div>
        <div className="mt-4 flex items-end justify-between gap-3">
          <div className="min-w-0 flex-1">
            <div className="font-mono text-2xl font-bold leading-none tracking-tight text-[var(--text-primary)] tabular-nums">
              {lowStockCount}
            </div>
            <div className="mt-2 flex items-center gap-1.5 whitespace-nowrap text-[11px] leading-4 text-[var(--text-muted)]">
              <TrendingDown className="h-3 w-3 shrink-0 text-rose-600 dark:text-rose-400" />
              <span className="truncate">{slowMovingCount} products selling slowly</span>
            </div>
          </div>
          <MiniBarcodeSparkline ratio={Math.min(1, lowStockCount / Math.max(1, totalSkus))} />
        </div>
      </Link>
    </div>
  );
}
