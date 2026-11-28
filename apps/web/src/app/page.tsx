'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ArrowRight, ArrowUpRight, FileScan, MessageSquare, RotateCcw, Sparkles } from 'lucide-react';
import { useShop } from '@/components/ShopProvider';

export default function DashboardPage() {
  const router = useRouter();
  const { dashboard, busy, sendChatCommand, handleUndo } = useShop();
  const [quickPrompt, setQuickPrompt] = useState('');

  const skus = dashboard?.skus ?? [];
  const customers = dashboard?.customers ?? [];
  const transactions = dashboard?.transactions ?? [];

  const todayLabel = useMemo(
    () =>
      new Date().toLocaleDateString('en-IN', {
        weekday: 'long',
        day: 'numeric',
        month: 'short',
      }),
    []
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
    const deadStock = skus.filter((s) => s.is_dead_stock);
    const activeSales = transactions.filter((t) => !t.undone && t.tx_type.startsWith('sale_'));
    const salesTotal = activeSales.reduce((sum, t) => sum + t.total_amount, 0);

    return {
      expiringTomorrow,
      expiryValueAtRisk: Math.round(expiryValueAtRisk),
      lowStock,
      deadStock,
      salesTotal,
      salesCount: activeSales.length,
      receivables: dashboard?.totalKhataOutstanding ?? 0,
    };
  }, [skus, transactions, dashboard?.totalKhataOutstanding]);

  const launchAssistantPrompt = async (prompt: string) => {
    const text = prompt.trim();
    if (!text) return;
    setQuickPrompt('');
    router.push('/assistant');
    await sendChatCommand(text);
  };

  const handleQuickSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!quickPrompt.trim() || busy) return;
    await launchAssistantPrompt(quickPrompt);
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-[-0.02em] text-zinc-100">Dashboard</h1>
          <p className="mt-1 text-xs text-zinc-500">
            {todayLabel} · Store overview, batch expiry alerts, and live sales activity
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Link
            href="/bills"
            className="inline-flex items-center gap-1.5 rounded-lg border border-white/[0.08] bg-[#121216] px-3 py-1.5 text-xs font-medium text-zinc-300 hover:bg-[#17171C] transition-colors"
          >
            <FileScan className="h-3.5 w-3.5 text-zinc-400" />
            Scan Bill
          </Link>
          <Link
            href="/assistant"
            className="inline-flex items-center gap-1.5 rounded-lg bg-zinc-100 px-3 py-1.5 text-xs font-semibold text-zinc-950 hover:bg-white transition-colors"
          >
            <MessageSquare className="h-3.5 w-3.5" />
            Open Assistant
          </Link>
        </div>
      </div>

      {/* Inline Quick Command Bar */}
      <div className="rounded-xl border border-white/[0.08] bg-[#121216] p-3">
        <form onSubmit={handleQuickSubmit} className="flex items-center gap-2">
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-white/[0.05] text-zinc-300">
            <Sparkles className="h-3.5 w-3.5" />
          </div>
          <input
            type="text"
            value={quickPrompt}
            onChange={(e) => setQuickPrompt(e.target.value)}
            placeholder="Ask Torus anything, dictate a sale, check stock, or run your daily briefing..."
            className="flex-1 bg-transparent px-1 py-1.5 text-[13px] text-zinc-100 placeholder-zinc-500 focus:outline-none min-w-0"
          />
          <button
            type="submit"
            disabled={busy || !quickPrompt.trim()}
            className="inline-flex items-center gap-1 rounded-lg bg-zinc-100 px-3 py-1.5 text-xs font-semibold text-zinc-950 hover:bg-white disabled:opacity-35 cursor-pointer shrink-0"
          >
            Ask
            <ArrowRight className="h-3.5 w-3.5" />
          </button>
        </form>

        <div className="mt-2.5 pt-2.5 border-t border-white/[0.05] flex flex-wrap items-center gap-1.5">
          {[
            { label: 'Daily Briefing', prompt: 'Aaj kya dhyan rakhna hai?' },
            { label: 'Draft Restock Orders', prompt: 'WhatsApp restock order bana do' },
            { label: 'Check Milk Stock', prompt: 'Amul doodh kitna bacha hai?' },
            {
              label: 'Credit Sale (Fresh Batch)',
              prompt:
                'Sharma ji ko teen nahi do aaj wala Amul doodh aur ek darjan ande khate mein likh do',
            },
          ].map((item) => (
            <button
              key={item.label}
              type="button"
              disabled={busy}
              onClick={() => void launchAssistantPrompt(item.prompt)}
              className="rounded-full border border-white/[0.07] bg-[#16161C] px-2.5 py-1 text-[11px] text-zinc-400 hover:border-white/[0.15] hover:text-zinc-100 transition-colors cursor-pointer"
            >
              {item.label}
            </button>
          ))}
        </div>
      </div>

      {/* 4-Column Metric Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 rounded-xl border border-white/[0.07] bg-[#121216] divide-y lg:divide-y-0 lg:divide-x divide-white/[0.06]">
        <Link href="/ledger" className="p-4 hover:bg-white/[0.02] transition-colors">
          <div className="flex items-center justify-between text-[11px] font-medium text-zinc-500">
            <span>Today&apos;s Sales</span>
            <ArrowUpRight className="h-3.5 w-3.5 text-zinc-600" />
          </div>
          <div className="mt-1.5 font-mono text-xl font-semibold text-zinc-100 tabular-nums">
            ₹{metrics.salesTotal.toLocaleString('en-IN')}
          </div>
          <div className="mt-1 text-[11px] text-zinc-500">
            {metrics.salesCount} completed {metrics.salesCount === 1 ? 'sale' : 'sales'}
          </div>
        </Link>

        <Link href="/crm" className="p-4 hover:bg-white/[0.02] transition-colors">
          <div className="flex items-center justify-between text-[11px] font-medium text-zinc-500">
            <span>Customer Receivables</span>
            <ArrowUpRight className="h-3.5 w-3.5 text-zinc-600" />
          </div>
          <div className="mt-1.5 font-mono text-xl font-semibold text-zinc-100 tabular-nums">
            ₹{metrics.receivables.toLocaleString('en-IN')}
          </div>
          <div className="mt-1 text-[11px] text-zinc-500">
            Across {customers.length} credit accounts
          </div>
        </Link>

        <Link href="/inventory" className="p-4 hover:bg-white/[0.02] transition-colors">
          <div className="flex items-center justify-between text-[11px] font-medium text-zinc-500">
            <span className="inline-flex items-center gap-1.5">
              <span className="h-1.5 w-1.5 rounded-full bg-amber-400" />
              Expiring Tomorrow
            </span>
            <ArrowUpRight className="h-3.5 w-3.5 text-zinc-600" />
          </div>
          <div className="mt-1.5 font-mono text-xl font-semibold text-amber-300 tabular-nums">
            {metrics.expiringTomorrow.length}{' '}
            <span className="text-xs font-normal text-zinc-500">SKUs</span>
          </div>
          <div className="mt-1 font-mono text-[11px] text-zinc-500 tabular-nums">
            ₹{metrics.expiryValueAtRisk.toLocaleString('en-IN')} retail at risk
          </div>
        </Link>

        <Link href="/restock" className="p-4 hover:bg-white/[0.02] transition-colors">
          <div className="flex items-center justify-between text-[11px] font-medium text-zinc-500">
            <span className="inline-flex items-center gap-1.5">
              <span className="h-1.5 w-1.5 rounded-full bg-rose-400" />
              Low Stock &amp; Idle
            </span>
            <ArrowUpRight className="h-3.5 w-3.5 text-zinc-600" />
          </div>
          <div className="mt-1.5 font-mono text-xl font-semibold text-zinc-100 tabular-nums">
            {metrics.lowStock.length}{' '}
            <span className="text-xs font-normal text-zinc-500">low</span>
          </div>
          <div className="mt-1 text-[11px] text-zinc-500">
            {metrics.deadStock.length} slow-moving (30d+)
          </div>
        </Link>
      </div>

      {/* Main Executive 2-Column Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left 7 Cols: Recent Transactions + Low Stock Queue */}
        <div className="lg:col-span-7 space-y-6">
          <div className="rounded-xl border border-white/[0.07] bg-[#121216] overflow-hidden">
            <div className="flex items-center justify-between px-4 py-3 border-b border-white/[0.06]">
              <h2 className="text-[13px] font-medium text-zinc-200">Recent Transactions</h2>
              <Link
                href="/ledger"
                className="text-xs text-zinc-400 hover:text-zinc-100 transition-colors"
              >
                View all →
              </Link>
            </div>
            <div className="divide-y divide-white/[0.05]">
              {transactions.slice(0, 6).map((tx) => (
                <div
                  key={tx.id}
                  className={`flex items-center justify-between gap-4 px-4 py-3 text-xs ${
                    tx.undone ? 'opacity-45' : ''
                  }`}
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-[10px] uppercase tracking-wider text-zinc-500">
                        {tx.tx_type === 'sale_khata'
                          ? 'Credit Sale'
                          : tx.tx_type === 'khata_payment'
                            ? 'Payment'
                            : tx.tx_type === 'bill_ingest'
                              ? 'Stock Receipt'
                              : tx.tx_type.replace('sale_', '')}
                      </span>
                      {tx.customer_name && (
                        <span className="text-[11px] text-zinc-400">· {tx.customer_name}</span>
                      )}
                      {tx.undone && (
                        <span className="font-mono text-[10px] text-rose-400">REVERTED</span>
                      )}
                    </div>
                    <p className={`mt-0.5 truncate text-zinc-200 ${tx.undone ? 'line-through' : ''}`}>
                      {tx.summary}
                    </p>
                  </div>

                  <div className="flex items-center gap-2.5 shrink-0 tabular-nums">
                    <span className="font-mono text-zinc-100 font-medium">
                      ₹{tx.total_amount.toLocaleString('en-IN')}
                    </span>
                    {!tx.undone && tx.tx_type !== 'bill_ingest' && (
                      <button
                        type="button"
                        onClick={() => void handleUndo(tx.id)}
                        className="rounded-md p-1 text-zinc-500 hover:bg-white/[0.06] hover:text-rose-300 cursor-pointer"
                        title="Undo entry"
                      >
                        <RotateCcw className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Low Stock Watchlist */}
          <div className="rounded-xl border border-white/[0.07] bg-[#121216] overflow-hidden">
            <div className="flex items-center justify-between px-4 py-3 border-b border-white/[0.06]">
              <h2 className="text-[13px] font-medium text-zinc-200">
                Low Stock Watchlist ({metrics.lowStock.length})
              </h2>
              <Link
                href="/restock"
                className="text-xs text-zinc-400 hover:text-zinc-100 transition-colors"
              >
                Order restock →
              </Link>
            </div>
            <div className="divide-y divide-white/[0.05]">
              {metrics.lowStock.slice(0, 5).map((sku) => {
                const pct = Math.min(
                  100,
                  Math.round((sku.total_stock / Math.max(1, sku.reorder_point)) * 100)
                );
                return (
                  <div key={sku.id} className="px-4 py-3 text-xs space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-medium text-zinc-200 truncate">{sku.name}</span>
                      <span className="shrink-0 font-mono tabular-nums text-rose-400">
                        {sku.total_stock} / {sku.reorder_point}{' '}
                        <span className="text-[10px] text-zinc-500">{sku.base_unit}</span>
                      </span>
                    </div>
                    <div className="h-1 w-full rounded-full bg-white/[0.06] overflow-hidden">
                      <div className="h-full rounded-full bg-rose-400/80" style={{ width: `${pct}%` }} />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        {/* Right 5 Cols: Expiring Tomorrow (FEFO) + Customer Balances */}
        <div className="lg:col-span-5 space-y-6">
          <div className="rounded-xl border border-white/[0.07] bg-[#121216] overflow-hidden">
            <div className="flex items-center justify-between px-4 py-3 border-b border-white/[0.06]">
              <div className="flex items-center gap-2">
                <span className="h-1.5 w-1.5 rounded-full bg-amber-400" />
                <h2 className="text-[13px] font-medium text-zinc-200">Expiring Tomorrow</h2>
              </div>
              <Link
                href="/inventory"
                className="text-xs text-zinc-400 hover:text-zinc-100 transition-colors"
              >
                All batches →
              </Link>
            </div>
            <div className="divide-y divide-white/[0.05]">
              {metrics.expiringTomorrow.length === 0 ? (
                <div className="p-5 text-center text-xs text-zinc-500">
                  No batches expiring tomorrow.
                </div>
              ) : (
                metrics.expiringTomorrow.map((sku) => {
                  const expBatch = sku.batches.find((b) => (b.days_to_expiry ?? 99) <= 1);
                  const qty = expBatch?.qty_remaining ?? 0;
                  return (
                    <div
                      key={sku.id}
                      className="flex items-center justify-between px-4 py-3 text-xs"
                    >
                      <div className="min-w-0 pr-3">
                        <div className="truncate font-medium text-zinc-200">{sku.name}</div>
                        <div className="font-mono text-[10px] text-zinc-500">
                          {expBatch?.batch_code} · FEFO #1
                        </div>
                      </div>
                      <div className="shrink-0 text-right font-mono tabular-nums">
                        <div className="text-amber-300">
                          {qty} {sku.base_unit}
                        </div>
                        <div className="text-[10px] text-zinc-500">
                          ₹{Math.round(qty * sku.selling_price)}
                        </div>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>

          <div className="rounded-xl border border-white/[0.07] bg-[#121216] overflow-hidden">
            <div className="flex items-center justify-between px-4 py-3 border-b border-white/[0.06]">
              <h2 className="text-[13px] font-medium text-zinc-200">Top Customer Balances</h2>
              <Link
                href="/crm"
                className="text-xs text-zinc-400 hover:text-zinc-100 transition-colors"
              >
                All customers →
              </Link>
            </div>
            <div className="divide-y divide-white/[0.05]">
              {customers.slice(0, 4).map((c) => {
                const util = Math.min(
                  100,
                  Math.round((c.khata_balance / Math.max(1, c.credit_limit)) * 100)
                );
                return (
                  <div key={c.id} className="px-4 py-3 text-xs space-y-1.5">
                    <div className="flex items-center justify-between">
                      <div>
                        <div className="font-medium text-zinc-200">{c.name}</div>
                        <div className="text-[11px] text-zinc-500">{c.address}</div>
                      </div>
                      <div className="text-right font-mono tabular-nums">
                        <div className="font-medium text-zinc-100">
                          ₹{c.khata_balance.toLocaleString('en-IN')}
                        </div>
                        <div className="text-[10px] text-zinc-500">{util}% limit</div>
                      </div>
                    </div>
                    <div className="h-1 w-full rounded-full bg-white/[0.06] overflow-hidden">
                      <div
                        className={`h-full rounded-full ${util > 75 ? 'bg-amber-400' : 'bg-zinc-400'}`}
                        style={{ width: `${util}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
