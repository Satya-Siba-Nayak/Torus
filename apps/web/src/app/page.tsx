'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import { Database, FileScan, Plus, RotateCcw } from 'lucide-react';
import { useShop } from '@/components/ShopProvider';
import { BatchOrderTimeline } from '@/components/dashboard/BatchOrderTimeline';
import { DashboardSkeleton } from '@/components/dashboard/DashboardSkeleton';
import { DateRangePicker, addDaysIso, toLocalIsoDate } from '@/components/dashboard/DateRangePicker';
import { InventoryStatusDonut } from '@/components/dashboard/InventoryStatusDonut';
import { KpiStrip } from '@/components/dashboard/KpiStrip';
import {
  SalesActivityChart,
  aggregateSalesActivityByDay,
  extractIsoDay,
} from '@/components/dashboard/SalesActivityChart';
import { useLocalUserName, useTimeGreeting } from '@/lib/user-prefs';

export default function DashboardPage() {
  const { dashboard, loading, handleUndo, openSettings, openScanner } = useShop();
  const [rangeDays, setRangeDays] = useState<14 | 7>(14);
  const [customStartDate, setCustomStartDate] = useState<string | null>(null);
  const [userName] = useLocalUserName();
  const greeting = useTimeGreeting(userName);

  const skus = useMemo(() => dashboard?.skus ?? [], [dashboard?.skus]);
  const customers = useMemo(() => dashboard?.customers ?? [], [dashboard?.customers]);
  const transactions = useMemo(() => dashboard?.transactions ?? [], [dashboard?.transactions]);
  const salesOrders = useMemo(() => dashboard?.salesOrders ?? [], [dashboard?.salesOrders]);
  const invoices = useMemo(() => dashboard?.invoices ?? [], [dashboard?.invoices]);

  const customEndDate = useMemo(
    () => (customStartDate ? addDaysIso(customStartDate, rangeDays - 1) : null),
    [customStartDate, rangeDays]
  );

  const todayIso = toLocalIsoDate(new Date());
  const chartStartDate = customStartDate ?? addDaysIso(todayIso, -(rangeDays - 1));
  const chartEndDate = customStartDate ? addDaysIso(customStartDate, rangeDays - 1) : todayIso;

  const activeSalesDays = useMemo(() => {
    const byDay = aggregateSalesActivityByDay(transactions, invoices, salesOrders);
    const active = new Set<string>();
    for (const [day, entry] of byDay.entries()) {
      if (entry.count > 0) active.add(day);
    }
    return active;
  }, [transactions, invoices, salesOrders]);

  const salesTransactions = useMemo(
    () => transactions.filter((t) => t.tx_type !== 'bill_ingest'),
    [transactions]
  );

  const metrics = useMemo(() => {
    const expiringTomorrow = skus.filter((s) => s.has_expiring_tomorrow);
    const expiryValueAtRisk = expiringTomorrow.reduce((sum, s) => {
      const expQty = s.batches
        .filter((b) => (b.days_to_expiry ?? 99) <= 1)
        .reduce((bs, b) => bs + b.qty_remaining, 0);
      return sum + expQty * s.selling_price;
    }, 0);

    const lowStock = skus.filter((s) => s.is_low_stock);
    const slowMoving = skus.filter((s) => s.is_dead_stock);
    const healthyCount = Math.max(
      0,
      skus.length -
        new Set([
          ...expiringTomorrow.map((s) => s.id),
          ...lowStock.map((s) => s.id),
          ...slowMoving.map((s) => s.id),
        ]).size
    );

    const inSelectedWindow = (ts: string | null | undefined) => {
      if (!customStartDate || !customEndDate) return true;
      const day = extractIsoDay(ts);
      return day !== null && day >= customStartDate && day <= customEndDate;
    };

    const activeSales = salesTransactions.filter(
      (t) => !t.undone && t.tx_type.startsWith('sale_') && inSelectedWindow(t.created_at)
    );
    const nonDraftInvoices = invoices.filter(
      (i) => i.status !== 'draft' && inSelectedWindow(i.created_at)
    );
    const txSalesTotal = activeSales.reduce((sum, t) => sum + t.total_amount, 0);
    const invoicedTotal = nonDraftInvoices.reduce((sum, i) => sum + i.total_amount, 0);
    const salesTotal = txSalesTotal > 0 ? txSalesTotal : invoicedTotal;
    const salesCount = activeSales.length > 0 ? activeSales.length : nonDraftInvoices.length;

    const totalCreditLimit = customers.reduce((s, c) => s + c.credit_limit, 0);

    return {
      expiringTomorrow,
      expiryValueAtRisk: Math.round(expiryValueAtRisk),
      lowStock,
      slowMoving,
      healthyCount,
      salesTotal,
      salesCount,
      receivables: dashboard?.totalKhataOutstanding ?? 0,
      creditUtilRatio:
        totalCreditLimit > 0
          ? Math.min(1, (dashboard?.totalKhataOutstanding ?? 0) / totalCreditLimit)
          : 0,
    };
  }, [skus, salesTransactions, invoices, customers, dashboard?.totalKhataOutstanding, customStartDate, customEndDate]);

  if (loading && !dashboard) {
    return <DashboardSkeleton />;
  }

  const isEmptyStore =
    skus.length === 0 && customers.length === 0 && transactions.length === 0;

  return (
    <div className="space-y-6 pb-20 lg:pb-16">
      {/* Empty Store Onboarding Banner (shown only after an intentional Database Wipe) */}
      {isEmptyStore && (
        <div className="torus-card rounded-2xl border-emerald-500/35 bg-emerald-500/[0.06] p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <div className="text-sm font-semibold text-[var(--text-primary)]">
              Fresh Empty Store Ready
            </div>
            <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
              Your database is clean. Add products manually, scan a wholesale bill with Camera OCR,
              or repopulate the 30-SKU showcase demo data using your Admin PIN.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => openScanner('inventory')}
              className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-500 px-3.5 py-2 text-xs font-semibold text-white hover:bg-emerald-600 cursor-pointer"
            >
              <FileScan className="h-3.5 w-3.5" />
              Scan First Bill
            </button>
            <button
              type="button"
              onClick={() => openSettings('database')}
              className="torus-btn-primary inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold cursor-pointer"
            >
              <Database className="h-3.5 w-3.5" />
              Load Demo Data
            </button>
          </div>
        </div>
      )}
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <p className="text-xs font-medium text-[var(--text-muted)]">{greeting}</p>
          <h1 className="mt-0.5 text-2xl sm:text-[28px] font-bold tracking-[-0.03em] text-[var(--text-primary)]">
            Here&apos;s your store overview
          </h1>
          <p className="mt-1 text-xs sm:text-[13px] text-[var(--text-secondary)]">
            Live inventory batches, GST billing, and customer receivables synced in real time.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 self-start md:self-auto">
          <DateRangePicker
            startDate={customStartDate}
            rangeDays={rangeDays}
            chartStartDate={chartStartDate}
            chartEndDate={chartEndDate}
            activeSalesDays={activeSalesDays}
            onRangeChange={(days) => setRangeDays(days)}
            onSelectStartDate={(iso) => setCustomStartDate(iso)}
            onReset={() => setCustomStartDate(null)}
          />

          <Link
            href="/bills"
            className="torus-card inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors"
          >
            <FileScan className="h-3.5 w-3.5" />
            Scan Bill
          </Link>

          <Link
            href="/assistant"
            className="torus-btn-primary inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-semibold shadow-sm transition-opacity"
          >
            <Plus className="h-3.5 w-3.5" />
            Record Sale
          </Link>
        </div>
      </div>

      {/* Top 4 KPI Cards */}
      <KpiStrip
        salesTotal={metrics.salesTotal}
        salesCount={metrics.salesCount}
        receivables={metrics.receivables}
        customersCount={customers.length}
        creditUtilRatio={metrics.creditUtilRatio}
        expiringCount={metrics.expiringTomorrow.length}
        expiryValueAtRisk={metrics.expiryValueAtRisk}
        lowStockCount={metrics.lowStock.length}
        slowMovingCount={metrics.slowMoving.length}
        totalSkus={skus.length}
      />

      {/* Analytics Row: Real DB Sales Activity Chart + Inventory Status Donut */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <SalesActivityChart
          transactions={transactions}
          invoices={invoices}
          salesOrders={salesOrders}
          rangeDays={rangeDays}
          customStartDate={customStartDate}
          onRangeChange={setRangeDays}
          onClearCustomStart={() => setCustomStartDate(null)}
          onOpenDatabaseSettings={() => openSettings('database')}
        />

        <InventoryStatusDonut
          totalSkus={skus.length}
          healthyCount={metrics.healthyCount}
          lowStockCount={metrics.lowStock.length}
          expiringCount={metrics.expiringTomorrow.length}
          slowMovingCount={metrics.slowMoving.length}
        />
      </div>

      {/* Operational Row: Timeline + Priority Watchlist & Recent Activity */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        <BatchOrderTimeline
          expiringTomorrow={metrics.expiringTomorrow}
          salesOrders={salesOrders}
        />

        <div className="lg:col-span-4 space-y-5">
          <section className="torus-card rounded-2xl overflow-hidden">
            <div className="flex items-center justify-between px-4 py-3.5 border-b border-[var(--border-hairline)]">
              <h2 className="text-sm font-semibold text-[var(--text-primary)]">
                Priority Watchlist
              </h2>
              <Link
                href="/inventory"
                className="rounded-lg border border-[var(--border-hairline)] px-2.5 py-1 text-[11px] font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
              >
                View all
              </Link>
            </div>
            <div className="divide-y divide-[var(--border-hairline)]">
              {metrics.expiringTomorrow.length === 0 && metrics.lowStock.length === 0 && (
                <div className="p-5 text-center text-xs text-[var(--text-muted)]">
                  No expiring or low-stock alerts right now.
                </div>
              )}
              {metrics.expiringTomorrow.slice(0, 2).map((sku) => {
                const expBatch = sku.batches.find((b) => (b.days_to_expiry ?? 99) <= 1);
                return (
                  <div key={`w-exp-${sku.id}`} className="flex items-center gap-3 px-4 py-3 text-xs">
                    <div className="w-11 shrink-0 text-center">
                      <div className="font-mono text-[10px] font-semibold uppercase text-amber-600 dark:text-amber-400">
                        Exp 1d
                      </div>
                      <div className="text-[10px] text-[var(--text-muted)]">FEFO</div>
                    </div>
                    <span className="h-2 w-2 rounded-full bg-amber-500 shrink-0" />
                    <div className="min-w-0 flex-1">
                      <div className="font-medium text-[var(--text-primary)] truncate">
                        {sku.name}
                      </div>
                      <div className="text-[11px] text-[var(--text-muted)]">
                        {expBatch?.qty_remaining ?? 0} {sku.base_unit} left · {expBatch?.batch_code}
                      </div>
                    </div>
                  </div>
                );
              })}

              {metrics.lowStock.slice(0, 2).map((sku) => (
                <div key={`w-low-${sku.id}`} className="flex items-center gap-3 px-4 py-3 text-xs">
                  <div className="w-11 shrink-0 text-center">
                    <div className="font-mono text-[10px] font-semibold uppercase text-rose-600 dark:text-rose-400">
                      Low
                    </div>
                    <div className="text-[10px] text-[var(--text-muted)]">Stock</div>
                  </div>
                  <span className="h-2 w-2 rounded-full bg-rose-500 shrink-0" />
                  <div className="min-w-0 flex-1">
                    <div className="font-medium text-[var(--text-primary)] truncate">
                      {sku.name}
                    </div>
                    <div className="text-[11px] text-[var(--text-muted)]">
                      {sku.total_stock} / {sku.reorder_point} {sku.base_unit}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </section>

          <section className="torus-card rounded-2xl overflow-hidden">
            <div className="flex items-center justify-between px-4 py-3.5 border-b border-[var(--border-hairline)]">
              <h2 className="text-sm font-semibold text-[var(--text-primary)]">Recent Activity</h2>
              <Link
                href="/ledger"
                className="rounded-lg border border-[var(--border-hairline)] px-2.5 py-1 text-[11px] font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
              >
                View all
              </Link>
            </div>
            <div className="divide-y divide-[var(--border-hairline)]">
              {salesTransactions.length === 0 ? (
                <div className="p-5 text-center text-xs text-[var(--text-muted)]">
                  No sales yet. Tap Ask Torus below to log a voice sale.
                </div>
              ) : (
                salesTransactions.slice(0, 4).map((tx) => (
                  <div
                    key={tx.id}
                    className={`flex items-center justify-between gap-2.5 px-4 py-3 text-xs ${
                      tx.undone ? 'opacity-45' : ''
                    }`}
                  >
                    <div className="min-w-0 flex-1">
                      <div
                        className={`font-medium text-[var(--text-primary)] truncate ${
                          tx.undone ? 'line-through' : ''
                        }`}
                      >
                        {tx.summary}
                      </div>
                      <div className="mt-0.5 text-[11px] text-[var(--text-muted)]">
                        {tx.customer_name || tx.tx_type.replace('sale_', '').toUpperCase()}
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <span className="font-mono font-semibold text-[var(--text-primary)] tabular-nums">
                        ₹{tx.total_amount.toLocaleString('en-IN')}
                      </span>
                      {!tx.undone && (
                        <button
                          type="button"
                          onClick={() => void handleUndo(tx.id)}
                          title="Undo entry"
                          className="rounded-lg p-1 text-[var(--text-muted)] hover:bg-[var(--bg-hover)] hover:text-rose-500 cursor-pointer"
                        >
                          <RotateCcw className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                ))
              )}
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
