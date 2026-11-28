'use client';

import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  BookOpen,
  Clock,
  History,
  Package,
  RotateCcw,
  Search,
} from 'lucide-react';
import type { KhataCustomer, SkuRecord, TransactionRecord } from '@torus/shared';

interface InventoryLedgerProps {
  skus: SkuRecord[];
  customers: KhataCustomer[];
  transactions: TransactionRecord[];
  onUndoTransaction: (txId: number) => Promise<void>;
}

export function InventoryLedger({
  skus,
  customers,
  transactions,
  onUndoTransaction,
}: InventoryLedgerProps) {
  const [filter, setFilter] = useState<'all' | 'expiring' | 'low_stock' | 'dead_stock'>('all');
  const [search, setSearch] = useState('');

  const filteredSkus = useMemo(() => {
    return skus.filter((s) => {
      if (filter === 'expiring' && !s.has_expiring_tomorrow) return false;
      if (filter === 'low_stock' && !s.is_low_stock) return false;
      if (filter === 'dead_stock' && !s.is_dead_stock) return false;
      if (search.trim()) {
        const q = search.toLowerCase();
        return (
          s.name.toLowerCase().includes(q) ||
          s.category.toLowerCase().includes(q) ||
          s.sku_code.toLowerCase().includes(q) ||
          s.hinglish_aliases.some((a) => a.toLowerCase().includes(q))
        );
      }
      return true;
    });
  }, [skus, filter, search]);

  const counts = useMemo(
    () => ({
      all: skus.length,
      expiring: skus.filter((s) => s.has_expiring_tomorrow).length,
      low: skus.filter((s) => s.is_low_stock).length,
      dead: skus.filter((s) => s.is_dead_stock).length,
    }),
    [skus]
  );

  return (
    <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
      {/* Left 8 cols: 20-SKU FEFO Batch Inventory Table */}
      <div className="xl:col-span-8 rounded-2xl border border-zinc-800/90 bg-[#111114] p-4 sm:p-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
          <div className="flex items-center gap-2">
            <Package className="h-4 w-4 text-emerald-400" />
            <h2 className="text-sm font-semibold text-zinc-100">
              Live FEFO Inventory &amp; Batch Shelf-Life
            </h2>
          </div>

          <div className="relative w-full sm:w-60">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-zinc-500" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search SKU or Hinglish..."
              className="w-full rounded-lg border border-zinc-800 bg-zinc-950 pl-8 pr-3 py-1.5 text-xs text-zinc-200 placeholder-zinc-500 focus:border-emerald-500/60 focus:outline-none"
            />
          </div>
        </div>

        {/* Filter Pills */}
        <div className="flex flex-wrap gap-1.5 mb-4">
          {[
            { id: 'all', label: `All SKUs (${counts.all})` },
            { id: 'expiring', label: `Expiring Tomorrow (${counts.expiring})` },
            { id: 'low_stock', label: `Low Stock (${counts.low})` },
            { id: 'dead_stock', label: `Dead Stock 30d+ (${counts.dead})` },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setFilter(tab.id as typeof filter)}
              className={`rounded-lg px-2.5 py-1 text-xs font-medium transition cursor-pointer ${
                filter === tab.id
                  ? 'bg-zinc-100 text-zinc-950'
                  : 'border border-zinc-800 bg-zinc-900/70 text-zinc-400 hover:text-zinc-200'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-zinc-800/90 text-[11px] uppercase tracking-wider text-zinc-500">
                <th className="pb-2.5 pr-3 font-medium">SKU / Batches (FEFO Order)</th>
                <th className="pb-2.5 px-2 font-medium text-right">Stock</th>
                <th className="pb-2.5 px-2 font-medium text-right">MRP</th>
                <th className="pb-2.5 pl-2 font-medium text-right">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-800/60 text-xs">
              {filteredSkus.map((sku) => (
                <tr key={sku.id} className="hover:bg-zinc-900/40 transition-colors">
                  <td className="py-3 pr-3">
                    <div className="flex items-center gap-2">
                      <span className="font-medium text-zinc-100">{sku.name}</span>
                      <span className="font-mono text-[10px] text-zinc-500">{sku.category}</span>
                    </div>
                    <div className="mt-1.5 flex flex-wrap gap-1.5">
                      {sku.batches.length === 0 ? (
                        <span className="rounded bg-rose-500/15 px-1.5 py-0.5 font-mono text-[10px] text-rose-300">
                          OUT OF STOCK
                        </span>
                      ) : (
                        sku.batches.map((b) => {
                          const urgent = (b.days_to_expiry ?? 99) <= 1;
                          return (
                            <span
                              key={b.id}
                              className={`inline-flex items-center gap-1 rounded-md border px-1.5 py-0.5 font-mono text-[10px] tabular-nums ${
                                urgent
                                  ? 'border-amber-500/50 bg-amber-500/15 text-amber-200'
                                  : 'border-zinc-800 bg-zinc-950 text-zinc-400'
                              }`}
                            >
                              {urgent && <Clock className="h-2.5 w-2.5 text-amber-400" />}
                              <span>{b.batch_code}:</span>
                              <strong className={urgent ? 'text-amber-300' : 'text-zinc-200'}>
                                {b.qty_remaining}
                              </strong>
                              <span className="opacity-75">
                                ({urgent ? 'Exp Tomorrow' : `Exp ${b.expiry_date}`})
                              </span>
                            </span>
                          );
                        })
                      )}
                    </div>
                  </td>

                  <td className="py-3 px-2 text-right font-mono tabular-nums align-top">
                    <div
                      className={`font-semibold ${
                        sku.is_low_stock ? 'text-rose-400' : 'text-zinc-100'
                      }`}
                    >
                      {sku.total_stock} <span className="text-zinc-500 text-[10px]">{sku.base_unit}</span>
                    </div>
                    <div className="text-[10px] text-zinc-500">min {sku.reorder_point}</div>
                  </td>

                  <td className="py-3 px-2 text-right font-mono tabular-nums text-zinc-200 align-top">
                    ₹{sku.selling_price}
                  </td>

                  <td className="py-3 pl-2 text-right align-top">
                    <div className="inline-flex flex-col items-end gap-1">
                      {sku.has_expiring_tomorrow && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/15 border border-amber-500/40 px-2 py-0.5 text-[10px] font-medium text-amber-300">
                          <AlertTriangle className="h-2.5 w-2.5" />
                          FEFO Urgent
                        </span>
                      )}
                      {sku.is_low_stock && (
                        <span className="rounded-full bg-rose-500/15 border border-rose-500/40 px-2 py-0.5 text-[10px] font-medium text-rose-300">
                          Low Stock
                        </span>
                      )}
                      {sku.is_dead_stock && (
                        <span className="rounded-full bg-zinc-800 border border-zinc-700 px-2 py-0.5 text-[10px] font-medium text-zinc-300">
                          Dead 30d+
                        </span>
                      )}
                      {!sku.has_expiring_tomorrow && !sku.is_low_stock && !sku.is_dead_stock && (
                        <span className="rounded-full bg-emerald-500/10 border border-emerald-500/30 px-2 py-0.5 text-[10px] font-medium text-emerald-400">
                          Healthy
                        </span>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Right 4 cols: Khata Ledger + Recent Transactions */}
      <div className="xl:col-span-4 space-y-5">
        {/* Khata Customers */}
        <div className="rounded-2xl border border-zinc-800/90 bg-[#111114] p-4 sm:p-5">
          <div className="flex items-center justify-between mb-3.5">
            <div className="flex items-center gap-2">
              <BookOpen className="h-4 w-4 text-violet-400" />
              <h2 className="text-sm font-semibold text-zinc-100">Khata Customer Ledger</h2>
            </div>
            <span className="font-mono text-xs text-violet-300 tabular-nums">
              ₹
              {customers
                .reduce((sum, c) => sum + c.khata_balance, 0)
                .toLocaleString('en-IN')}{' '}
              due
            </span>
          </div>

          <div className="space-y-2">
            {customers.map((c) => (
              <div
                key={c.id}
                className="flex items-center justify-between rounded-xl border border-zinc-800/80 bg-zinc-950/70 px-3 py-2.5"
              >
                <div className="min-w-0 pr-2">
                  <div className="text-xs font-semibold text-zinc-100">{c.name}</div>
                  <div className="truncate text-[11px] text-zinc-500">{c.address}</div>
                </div>
                <div className="shrink-0 text-right tabular-nums">
                  <div className="font-mono text-sm font-bold text-amber-300">
                    ₹{c.khata_balance.toLocaleString('en-IN')}
                  </div>
                  <div className="font-mono text-[10px] text-zinc-500">
                    limit ₹{c.credit_limit.toLocaleString('en-IN')}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Recent Transactions */}
        <div className="rounded-2xl border border-zinc-800/90 bg-[#111114] p-4 sm:p-5">
          <div className="flex items-center gap-2 mb-3.5">
            <History className="h-4 w-4 text-zinc-400" />
            <h2 className="text-sm font-semibold text-zinc-100">Recent Galla Entries</h2>
          </div>

          <div className="space-y-2 max-h-80 overflow-y-auto pr-1">
            {transactions.map((tx) => (
              <div
                key={tx.id}
                className={`rounded-xl border px-3 py-2.5 text-xs ${
                  tx.undone
                    ? 'border-zinc-800/50 bg-zinc-950/30 opacity-55'
                    : 'border-zinc-800/80 bg-zinc-950/80'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <span
                        className={`rounded px-1.5 py-0.5 font-mono text-[10px] uppercase ${
                          tx.tx_type === 'sale_khata'
                            ? 'bg-violet-500/15 text-violet-300'
                            : tx.tx_type === 'bill_ingest'
                              ? 'bg-cyan-500/15 text-cyan-300'
                              : 'bg-emerald-500/15 text-emerald-300'
                        }`}
                      >
                        {tx.tx_type.replace('_', ' ')}
                      </span>
                      {tx.undone && (
                        <span className="rounded bg-rose-500/20 px-1.5 py-0.5 font-mono text-[10px] text-rose-300">
                          UNDONE
                        </span>
                      )}
                    </div>
                    <p className={`mt-1 text-zinc-200 ${tx.undone ? 'line-through' : ''}`}>
                      {tx.summary}
                    </p>
                  </div>
                  <div className="shrink-0 text-right tabular-nums">
                    <div className="font-mono font-semibold text-zinc-100">₹{tx.total_amount}</div>
                    {!tx.undone && tx.tx_type !== 'bill_ingest' && (
                      <button
                        type="button"
                        onClick={() => void onUndoTransaction(tx.id)}
                        className="mt-1 inline-flex items-center gap-1 text-[10px] text-rose-400 hover:text-rose-300 cursor-pointer"
                      >
                        <RotateCcw className="h-2.5 w-2.5" />
                        Undo
                      </button>
                    )}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
