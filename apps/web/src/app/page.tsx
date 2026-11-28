'use client';

import React, { useMemo } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ArrowUpRight, RotateCcw } from 'lucide-react';
import { useShop } from '@/components/ShopProvider';
import { VoiceConsole } from '@/components/VoiceConsole';

export default function PosCounterPage() {
  const router = useRouter();
  const {
    dashboard,
    busy,
    aiStatus,
    lastVoiceResponse,
    executeVoiceTranscript,
    executeVoiceAudio,
    handleUndo,
  } = useShop();

  const skus = dashboard?.skus ?? [];
  const customers = dashboard?.customers ?? [];
  const transactions = dashboard?.transactions ?? [];

  const stats = useMemo(() => {
    const expiringTomorrow = skus.filter((s) => s.has_expiring_tomorrow);
    const lowStock = skus.filter((s) => s.is_low_stock);
    const deadStock = skus.filter((s) => s.is_dead_stock);
    const totalSalesToday = transactions
      .filter((t) => !t.undone && t.tx_type.startsWith('sale_'))
      .reduce((sum, t) => sum + t.total_amount, 0);
    return {
      expiringTomorrow,
      lowStock,
      deadStock,
      totalSalesToday,
      khataDue: dashboard?.totalKhataOutstanding ?? 0,
    };
  }, [skus, transactions, dashboard?.totalKhataOutstanding]);

  const onTranscript = async (transcript: string) => {
    const res = await executeVoiceTranscript(transcript);
    if (res?.intent === 'briefing') router.push('/briefing');
    if (res?.intent === 'restock') router.push('/restock');
  };

  const onAudio = async (audioBase64: string, mimeType: string) => {
    const res = await executeVoiceAudio(audioBase64, mimeType);
    if (res?.intent === 'briefing') router.push('/briefing');
    if (res?.intent === 'restock') router.push('/restock');
  };

  return (
    <div className="space-y-7">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-[-0.02em] text-zinc-100">POS Counter</h1>
          <p className="mt-1 text-xs text-zinc-500">
            Voice-first Hinglish billing, automatic FEFO batch deduction, and instant Khata posting
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Link
            href="/briefing"
            className="inline-flex items-center gap-1 rounded-lg border border-white/[0.08] bg-[#121216] px-3 py-1.5 text-xs font-medium text-zinc-300 hover:bg-[#17171C]"
          >
            Morning Briefing
            <ArrowUpRight className="h-3.5 w-3.5 text-zinc-500" />
          </Link>
          <Link
            href="/bills"
            className="inline-flex items-center gap-1 rounded-lg border border-white/[0.08] bg-[#121216] px-3 py-1.5 text-xs font-medium text-zinc-300 hover:bg-[#17171C]"
          >
            Scan Supplier Bill
            <ArrowUpRight className="h-3.5 w-3.5 text-zinc-500" />
          </Link>
        </div>
      </div>

      {/* Primary Voice Console */}
      <VoiceConsole
        aiStatus={aiStatus}
        busy={busy}
        lastResponse={lastVoiceResponse}
        onExecuteTranscript={onTranscript}
        onExecuteAudio={onAudio}
        onQuickUndo={handleUndo}
      />

      {/* Restrained Hairline Metric Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 rounded-xl border border-white/[0.07] bg-[#121216] divide-y lg:divide-y-0 lg:divide-x divide-white/[0.06]">
        <Link href="/ledger" className="p-4 hover:bg-white/[0.02] transition-colors">
          <div className="text-[11px] font-medium text-zinc-500">Counter Sales</div>
          <div className="mt-1.5 font-mono text-xl font-semibold text-zinc-100 tabular-nums">
            ₹{stats.totalSalesToday.toLocaleString('en-IN')}
          </div>
          <div className="mt-1 text-[11px] text-zinc-500">Active Galla entries</div>
        </Link>

        <Link href="/crm" className="p-4 hover:bg-white/[0.02] transition-colors">
          <div className="text-[11px] font-medium text-zinc-500">Khata Receivables</div>
          <div className="mt-1.5 font-mono text-xl font-semibold text-zinc-100 tabular-nums">
            ₹{stats.khataDue.toLocaleString('en-IN')}
          </div>
          <div className="mt-1 text-[11px] text-zinc-500">{customers.length} regular accounts</div>
        </Link>

        <Link href="/inventory" className="p-4 hover:bg-white/[0.02] transition-colors">
          <div className="flex items-center gap-1.5 text-[11px] font-medium text-zinc-500">
            <span className="h-1.5 w-1.5 rounded-full bg-amber-400" />
            Expiring Tomorrow
          </div>
          <div className="mt-1.5 font-mono text-xl font-semibold text-amber-300 tabular-nums">
            {stats.expiringTomorrow.length}{' '}
            <span className="text-xs font-normal text-zinc-500">SKUs</span>
          </div>
          <div className="mt-1 text-[11px] text-zinc-500">FEFO priority push</div>
        </Link>

        <Link href="/restock" className="p-4 hover:bg-white/[0.02] transition-colors">
          <div className="flex items-center gap-1.5 text-[11px] font-medium text-zinc-500">
            <span className="h-1.5 w-1.5 rounded-full bg-rose-400" />
            Low Stock / Reorder
          </div>
          <div className="mt-1.5 font-mono text-xl font-semibold text-zinc-100 tabular-nums">
            {stats.lowStock.length}{' '}
            <span className="text-xs font-normal text-zinc-500">SKUs</span>
          </div>
          <div className="mt-1 text-[11px] text-zinc-500">
            {stats.deadStock.length} dead stock (30d+)
          </div>
        </Link>
      </div>

      {/* Counter Workspace: Recent Entries + Urgent Watchlist */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Recent Entries */}
        <div className="lg:col-span-7 rounded-xl border border-white/[0.07] bg-[#121216] overflow-hidden">
          <div className="flex items-center justify-between px-4 py-3 border-b border-white/[0.06]">
            <h2 className="text-[13px] font-medium text-zinc-200">Recent Counter Entries</h2>
            <Link
              href="/ledger"
              className="text-xs text-zinc-400 hover:text-zinc-100 transition-colors"
            >
              View ledger →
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
                      {tx.tx_type.replace('_', ' ')}
                    </span>
                    {tx.undone && (
                      <span className="font-mono text-[10px] text-rose-400">REVERTED</span>
                    )}
                  </div>
                  <p className={`mt-0.5 truncate text-zinc-200 ${tx.undone ? 'line-through' : ''}`}>
                    {tx.summary}
                  </p>
                </div>

                <div className="flex items-center gap-3 shrink-0 tabular-nums">
                  <span className="font-mono text-zinc-100 font-medium">₹{tx.total_amount}</span>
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

        {/* Counter Watchlist (FEFO + Top Khata) */}
        <div className="lg:col-span-5 space-y-5">
          <div className="rounded-xl border border-white/[0.07] bg-[#121216] overflow-hidden">
            <div className="flex items-center justify-between px-4 py-3 border-b border-white/[0.06]">
              <h2 className="text-[13px] font-medium text-zinc-200">Push First Today (FEFO)</h2>
              <Link
                href="/inventory"
                className="text-xs text-zinc-400 hover:text-zinc-100 transition-colors"
              >
                All batches →
              </Link>
            </div>
            <div className="divide-y divide-white/[0.05]">
              {stats.expiringTomorrow.slice(0, 4).map((sku) => {
                const expBatch = sku.batches.find((b) => (b.days_to_expiry ?? 99) <= 1);
                return (
                  <div
                    key={sku.id}
                    className="flex items-center justify-between px-4 py-2.5 text-xs"
                  >
                    <div className="min-w-0 pr-3">
                      <div className="truncate font-medium text-zinc-200">{sku.name}</div>
                      <div className="font-mono text-[10px] text-zinc-500">
                        {expBatch?.batch_code} · Exp tomorrow
                      </div>
                    </div>
                    <div className="shrink-0 font-mono text-amber-300 tabular-nums">
                      {expBatch?.qty_remaining ?? 0} {sku.base_unit}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="rounded-xl border border-white/[0.07] bg-[#121216] overflow-hidden">
            <div className="flex items-center justify-between px-4 py-3 border-b border-white/[0.06]">
              <h2 className="text-[13px] font-medium text-zinc-200">Top Khata Balances</h2>
              <Link href="/crm" className="text-xs text-zinc-400 hover:text-zinc-100 transition-colors">
                Open CRM →
              </Link>
            </div>
            <div className="divide-y divide-white/[0.05]">
              {customers.slice(0, 4).map((c) => (
                <div
                  key={c.id}
                  className="flex items-center justify-between px-4 py-2.5 text-xs"
                >
                  <div>
                    <div className="font-medium text-zinc-200">{c.name}</div>
                    <div className="text-[11px] text-zinc-500">{c.address}</div>
                  </div>
                  <div className="font-mono font-medium text-zinc-100 tabular-nums">
                    ₹{c.khata_balance.toLocaleString('en-IN')}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
