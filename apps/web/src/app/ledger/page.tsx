'use client';

import React, { useMemo, useState } from 'react';
import { RotateCcw, Search } from 'lucide-react';
import { useShop } from '@/components/ShopProvider';

type TxFilter = 'all' | 'sale_cash' | 'sale_upi' | 'sale_khata' | 'khata_payment';

export default function TransactionsPage() {
  const { dashboard, handleUndo } = useShop();
  const transactions = dashboard?.transactions ?? [];
  const [filter, setFilter] = useState<TxFilter>('all');
  const [search, setSearch] = useState('');

  // Exclude bill_ingest stock receipts — those live under Inventory > Stock Receipts
  const salesAndPayments = useMemo(
    () => transactions.filter((tx) => tx.tx_type !== 'bill_ingest'),
    [transactions]
  );

  const filtered = useMemo(() => {
    return salesAndPayments.filter((tx) => {
      if (filter !== 'all' && tx.tx_type !== filter) return false;
      if (search.trim()) {
        const q = search.toLowerCase();
        return (
          tx.summary.toLowerCase().includes(q) ||
          (tx.transcript || '').toLowerCase().includes(q) ||
          (tx.customer_name || '').toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [salesAndPayments, filter, search]);

  return (
    <div className="space-y-6 pb-16">
      <div>
        <h1 className="text-xl font-semibold tracking-[-0.02em] text-zinc-100">Transactions</h1>
        <p className="mt-1 text-xs text-zinc-500">
          Sales and customer payment history with 1-click rollback
        </p>
      </div>

      {/* Filters */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1 rounded-lg border border-white/[0.07] bg-[#121216] p-1">
          {[
            { id: 'all', label: 'All' },
            { id: 'sale_cash', label: 'Cash' },
            { id: 'sale_upi', label: 'UPI' },
            { id: 'sale_khata', label: 'Credit Sale' },
            { id: 'khata_payment', label: 'Payment' },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setFilter(tab.id as TxFilter)}
              className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors cursor-pointer ${
                filter === tab.id
                  ? 'bg-white/[0.1] text-zinc-100'
                  : 'text-zinc-400 hover:text-zinc-200'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="relative sm:w-64">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-zinc-500" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search summary, customer..."
            className="w-full rounded-lg border border-white/[0.07] bg-[#121216] pl-8 pr-3 py-1.5 text-xs text-zinc-100 placeholder-zinc-500 focus:border-white/[0.2] focus:outline-none"
          />
        </div>
      </div>

      {/* Table */}
      <div className="rounded-xl border border-white/[0.07] bg-[#121216] overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-white/[0.06] text-[11px] font-medium uppercase tracking-[0.06em] text-zinc-500">
                <th className="py-3 pl-4 pr-3">ID / Type</th>
                <th className="py-3 px-3">Details</th>
                <th className="py-3 px-3">Customer</th>
                <th className="py-3 px-3 text-right">Amount</th>
                <th className="py-3 pl-3 pr-4 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/[0.05]">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-8 text-center text-xs text-zinc-500">
                    No matching transactions found.
                  </td>
                </tr>
              ) : (
                filtered.map((tx) => (
                  <tr key={tx.id} className={tx.undone ? 'opacity-45' : 'hover:bg-white/[0.02]'}>
                    <td className="py-3 pl-4 pr-3 align-top font-mono">
                      <div className="text-zinc-200">#{tx.id}</div>
                      <div className="text-[10px] uppercase text-zinc-500">
                        {tx.tx_type === 'sale_khata'
                          ? 'Credit Sale'
                          : tx.tx_type === 'khata_payment'
                            ? 'Payment'
                            : tx.tx_type.replace('sale_', '')}
                      </div>
                    </td>

                    <td className="py-3 px-3 align-top max-w-md">
                      <div className={`text-zinc-200 ${tx.undone ? 'line-through' : ''}`}>
                        {tx.summary}
                      </div>
                      {tx.transcript && (
                        <div className="mt-0.5 font-mono text-[10px] text-zinc-500 truncate">
                          &ldquo;{tx.transcript}&rdquo;
                        </div>
                      )}
                      <div className="mt-0.5 font-mono text-[10px] text-zinc-600">
                        {tx.created_at}
                      </div>
                    </td>

                    <td className="py-3 px-3 align-top text-zinc-300">
                      {tx.customer_name || <span className="text-zinc-600">Walk-in</span>}
                    </td>

                    <td className="py-3 px-3 align-top text-right font-mono font-medium text-zinc-100 tabular-nums">
                      ₹{tx.total_amount.toLocaleString('en-IN')}
                    </td>

                    <td className="py-3 pl-3 pr-4 align-top text-right">
                      {tx.undone ? (
                        <span className="font-mono text-[10px] text-rose-400">REVERTED</span>
                      ) : (
                        <button
                          type="button"
                          onClick={() => void handleUndo(tx.id)}
                          className="inline-flex items-center gap-1 rounded-md border border-white/[0.08] px-2 py-1 text-[11px] text-zinc-400 hover:border-rose-500/40 hover:text-rose-300 cursor-pointer"
                        >
                          <RotateCcw className="h-3 w-3" />
                          Undo
                        </button>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
