'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import { BarChart3, Database, Mic } from 'lucide-react';
import type { InvoiceRecord, SalesOrderRecord, TransactionRecord } from '@torus/shared';
import { addDaysIso, parseLocalIsoDate, toLocalIsoDate } from './DateRangePicker';

interface ActivityDayPoint {
  isoDate: string;
  label: string;
  fullDate: string;
  salesAmount: number;
  orders: number;
}

export function extractIsoDay(ts: string | null | undefined): string | null {
  if (!ts) return null;
  const clean = ts.trim().slice(0, 10);
  return /^\d{4}-\d{2}-\d{2}$/.test(clean) ? clean : null;
}

export function aggregateSalesActivityByDay(
  transactions: TransactionRecord[],
  invoices: InvoiceRecord[],
  salesOrders: SalesOrderRecord[]
): Map<string, { amount: number; count: number }> {
  const realByDay = new Map<string, { amount: number; count: number }>();
  const addReal = (day: string | null, amount: number) => {
    if (!day || amount <= 0) return;
    const cur = realByDay.get(day) ?? { amount: 0, count: 0 };
    cur.amount = Math.round((cur.amount + amount) * 100) / 100;
    cur.count += 1;
    realByDay.set(day, cur);
  };

  for (const tx of transactions) {
    if (!tx.undone && tx.tx_type.startsWith('sale_')) {
      addReal(extractIsoDay(tx.created_at), Number(tx.total_amount || 0));
    }
  }
  for (const inv of invoices) {
    if (inv.status !== 'draft') {
      addReal(extractIsoDay(inv.created_at), Number(inv.total_amount || 0));
    }
  }
  for (const so of salesOrders) {
    if (so.status === 'confirmed') {
      addReal(extractIsoDay(so.created_at), Number(so.total_amount || 0));
    }
  }

  return realByDay;
}

export function SalesActivityChart({
  transactions,
  invoices,
  salesOrders,
  rangeDays,
  customStartDate,
  onRangeChange,
  onClearCustomStart,
  onOpenDatabaseSettings,
}: {
  transactions: TransactionRecord[];
  invoices: InvoiceRecord[];
  salesOrders: SalesOrderRecord[];
  rangeDays: 14 | 7;
  customStartDate?: string | null;
  onRangeChange: (days: 14 | 7) => void;
  onClearCustomStart?: () => void;
  onOpenDatabaseSettings?: () => void;
}) {
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);
  const [cursorNotePos, setCursorNotePos] = useState<{ x: number; y: number } | null>(null);

  const effectiveDays = rangeDays;

  const activitySeries = useMemo<ActivityDayPoint[]>(() => {
    const realByDay = aggregateSalesActivityByDay(transactions, invoices, salesOrders);

    const now = new Date();
    const todayNoon = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 12, 0, 0, 0);

    return Array.from({ length: effectiveDays }).map((_, i) => {
      const isoDate = customStartDate
        ? addDaysIso(customStartDate, i)
        : toLocalIsoDate(
            new Date(
              todayNoon.getFullYear(),
              todayNoon.getMonth(),
              todayNoon.getDate() - (effectiveDays - 1 - i),
              12
            )
          );
      const d = parseLocalIsoDate(isoDate);
      const real = realByDay.get(isoDate);

      return {
        isoDate,
        label: d.toLocaleDateString('en-IN', { month: 'short', day: 'numeric' }),
        fullDate: d.toLocaleDateString('en-IN', {
          month: 'short',
          day: 'numeric',
          year: 'numeric',
        }),
        salesAmount: real?.amount ?? 0,
        orders: real?.count ?? 0,
      };
    });
  }, [transactions, invoices, salesOrders, effectiveDays, customStartDate]);

  const liveDaysCount = activitySeries.filter((p) => p.orders > 0).length;
  const totalRangeRevenue = activitySeries.reduce((s, p) => s + p.salesAmount, 0);
  const totalRangeOrders = activitySeries.reduce((s, p) => s + p.orders, 0);

  const activeHoverIdx =
    hoveredIdx !== null ? Math.min(hoveredIdx, Math.max(0, activitySeries.length - 1)) : null;
  const hoveredPoint = activeHoverIdx !== null ? (activitySeries[activeHoverIdx] ?? null) : null;
  const maxAmount = Math.max(500, ...activitySeries.map((p) => p.salesAmount));
  const maxOrders = Math.max(4, ...activitySeries.map((p) => p.orders));

  return (
    <section className="torus-card lg:col-span-8 rounded-2xl p-5 flex flex-col justify-between relative">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <BarChart3 className="h-4 w-4 text-[var(--text-secondary)]" />
            <h2 className="text-sm font-semibold text-[var(--text-primary)]">Sales Activity</h2>
            <span className="inline-flex items-center gap-1 rounded-full border border-[var(--border-hairline)] bg-[var(--bg-elevated)] px-2 py-0.5 text-[10px] font-medium text-[var(--text-secondary)]">
              <span
                className={`h-1.5 w-1.5 rounded-full ${
                  totalRangeOrders > 0 ? 'bg-emerald-500' : 'bg-zinc-400'
                }`}
              />
              {totalRangeOrders > 0
                ? `${liveDaysCount}/${effectiveDays} active days · ₹${Math.round(totalRangeRevenue).toLocaleString('en-IN')}`
                : 'No sales recorded yet'}
            </span>
          </div>
          <p className="mt-0.5 text-xs text-[var(--text-muted)]">
            100% live aggregation from your database sales, confirmed orders &amp; GST invoices.
          </p>
        </div>

        <div className="flex items-center gap-3">
          {totalRangeOrders > 0 && (
            <div className="hidden sm:flex items-center gap-3 text-[11px] text-[var(--text-secondary)]">
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2 w-2 rounded-full bg-emerald-500" />
                Live Revenue
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2 w-2 rounded-full bg-[var(--chart-line)]" />
                Order Trend
              </span>
            </div>
          )}
          <select
            value={customStartDate ? 'custom' : rangeDays}
            onChange={(e) => {
              const val = e.target.value;
              if (val === '14' || val === '7') {
                onClearCustomStart?.();
                onRangeChange(Number(val) as 14 | 7);
              }
            }}
            aria-label="Chart range"
            className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-elevated)] px-2.5 py-1.5 text-xs font-medium text-[var(--text-primary)] focus:outline-none cursor-pointer"
          >
            {customStartDate && (
              <option value="custom">
                {effectiveDays} days from{' '}
                {parseLocalIsoDate(customStartDate).toLocaleDateString('en-IN', {
                  month: 'short',
                  day: 'numeric',
                })}
              </option>
            )}
            <option value={14}>Last 14 days</option>
            <option value={7}>Last 7 days</option>
          </select>
        </div>
      </div>

      {/* Honest Empty State when DB has 0 sales/invoices/orders */}
      {totalRangeOrders === 0 ? (
        <div className="mt-6 flex min-h-[225px] flex-col items-center justify-center rounded-xl border border-dashed border-[var(--border-strong)] bg-[var(--bg-elevated)]/40 px-4 py-8 text-center">
          <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-hairline)] text-[var(--text-muted)]">
            <BarChart3 className="h-5 w-5" />
          </div>
          <h3 className="mt-3 text-sm font-semibold text-[var(--text-primary)]">
            {customStartDate
              ? `No sales recorded in this ${effectiveDays}-day window`
              : `No sales recorded in the last ${rangeDays} days`}
          </h3>
          <p className="mt-1 max-w-sm text-xs text-[var(--text-muted)] leading-relaxed">
            Your database is clean. Record your first sale via voice, barcode scanner, or invoice —
            or load rich showcase data from Settings.
          </p>
          <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
            <Link
              href="/assistant"
              className="torus-btn-primary inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold"
            >
              <Mic className="h-3.5 w-3.5" />
              Log First Sale
            </Link>
            {onOpenDatabaseSettings && (
              <button
                type="button"
                onClick={onOpenDatabaseSettings}
                className="torus-card inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--bg-hover)] cursor-pointer"
              >
                <Database className="h-3.5 w-3.5 text-emerald-500" />
                Load Demo Data
              </button>
            )}
          </div>
        </div>
      ) : (
        /* Interactive 100% Real DB Bar + Trend Line Chart */
        <div
          className="relative mt-6 h-[225px] select-none"
          onMouseLeave={() => {
            setHoveredIdx(null);
            setCursorNotePos(null);
          }}
          onMouseMove={(e) => {
            const rect = e.currentTarget.getBoundingClientRect();
            setCursorNotePos({
              x: Math.max(8, Math.min(rect.width - 210, e.clientX - rect.left + 14)),
              y: Math.max(8, Math.min(rect.height - 84, e.clientY - rect.top - 12)),
            });
          }}
        >
          {hoveredPoint && activeHoverIdx !== null && (
            <div
              className="torus-keep-dark pointer-events-none absolute z-20 w-[200px] rounded-xl border px-3 py-2.5 shadow-xl transition-all duration-75"
              style={
                cursorNotePos
                  ? { left: `${cursorNotePos.x}px`, top: `${cursorNotePos.y}px` }
                  : {
                      top: 0,
                      left: `clamp(8px, calc(${((activeHoverIdx + 0.5) / Math.max(1, activitySeries.length)) * 100}% - 100px), calc(100% - 208px))`,
                    }
              }
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-[10px] font-medium opacity-75">{hoveredPoint.fullDate}</span>
                <span className="rounded-full bg-emerald-400/20 px-1.5 py-0.5 text-[9px] font-semibold uppercase tracking-wider text-emerald-300">
                  Live DB
                </span>
              </div>
              <div className="mt-1.5 flex items-center justify-between gap-4 text-[11px]">
                <span className="opacity-80">Revenue</span>
                <span className="font-mono font-semibold tabular-nums">
                  ₹{Math.round(hoveredPoint.salesAmount).toLocaleString('en-IN')}
                </span>
              </div>
              <div className="flex items-center justify-between gap-4 text-[11px]">
                <span className="opacity-80">Orders / Bills</span>
                <span className="font-mono font-semibold tabular-nums">{hoveredPoint.orders}</span>
              </div>
            </div>
          )}

          <svg
            viewBox="0 0 640 190"
            className="h-full w-full overflow-visible"
            preserveAspectRatio="none"
          >
            {[0, 0.25, 0.5, 0.75, 1].map((t) => {
              const y = 26 + (1 - t) * 136;
              return (
                <line
                  key={t}
                  x1={0}
                  x2={640}
                  y1={y}
                  y2={y}
                  stroke="var(--border-hairline)"
                  strokeDasharray="3 3"
                />
              );
            })}

            {activitySeries.map((pt, idx) => {
              const slotW = 640 / Math.max(1, activitySeries.length);
              const barW = Math.min(24, slotW * 0.44);
              const x = idx * slotW + (slotW - barW) / 2;
              const h = pt.salesAmount > 0 ? Math.max(12, (pt.salesAmount / maxAmount) * 132) : 4;
              const y = 162 - h;
              const active = idx === activeHoverIdx;
              const fillColor =
                pt.salesAmount > 0
                  ? active
                    ? '#10B981'
                    : 'rgba(16, 185, 129, 0.68)'
                  : 'var(--chart-bar-muted)';

              return (
                <g
                  key={pt.isoDate}
                  className="cursor-pointer"
                  onMouseEnter={() => setHoveredIdx(idx)}
                >
                  <rect x={idx * slotW} y={16} width={slotW} height={154} fill="transparent" />
                  <rect
                    x={x}
                    y={y}
                    width={barW}
                    height={h}
                    rx={5}
                    fill={fillColor}
                    className="transition-all duration-150"
                  />
                  {active && pt.salesAmount > 0 && (
                    <circle
                      cx={x + barW / 2}
                      cy={y + 8}
                      r={3.5}
                      fill="var(--bg-surface)"
                      stroke="#10B981"
                      strokeWidth={2}
                    />
                  )}
                </g>
              );
            })}

            <polyline
              fill="none"
              stroke="var(--chart-line)"
              strokeWidth={1.75}
              strokeLinecap="round"
              strokeLinejoin="round"
              points={activitySeries
                .map((pt, idx) => {
                  const slotW = 640 / Math.max(1, activitySeries.length);
                  const cx = idx * slotW + slotW / 2;
                  const cy = 158 - (pt.orders / maxOrders) * 84;
                  return `${cx},${cy}`;
                })
                .join(' ')}
            />
          </svg>

          <div className="mt-1 flex items-center justify-between px-1 font-mono text-[10px] text-[var(--text-muted)]">
            {activitySeries.map((pt, idx) => {
              const show =
                idx === 0 ||
                idx === activitySeries.length - 1 ||
                idx % (effectiveDays === 14 ? 3 : 2) === 0;
              return (
                <span key={pt.isoDate} className={show ? 'opacity-100' : 'opacity-0 sm:opacity-60'}>
                  {show ? pt.label : '·'}
                </span>
              );
            })}
          </div>
        </div>
      )}
    </section>
  );
}
