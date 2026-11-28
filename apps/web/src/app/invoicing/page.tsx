'use client';

import React, { useMemo, useState } from 'react';
import { CheckCircle2, Printer, X } from 'lucide-react';
import type { InvoiceRecord } from '@torus/shared';
import { useShop } from '@/components/ShopProvider';
import { payInvoice } from '@/lib/api';

type InvFilter = 'all' | 'posted' | 'paid' | 'overdue';

export default function InvoicingPage() {
  const { dashboard, refreshDashboard, showToast } = useShop();
  const invoices = dashboard?.invoices ?? [];

  const [filter, setFilter] = useState<InvFilter>('all');
  const [payingId, setPayingId] = useState<number | null>(null);
  const [previewInv, setPreviewInv] = useState<InvoiceRecord | null>(null);

  const filtered = useMemo(
    () => invoices.filter((i) => (filter === 'all' ? true : i.status === filter)),
    [invoices, filter]
  );

  const stats = useMemo(() => {
    const total = invoices.reduce((s, i) => s + i.total_amount, 0);
    const paid = invoices.filter((i) => i.status === 'paid').reduce((s, i) => s + i.total_amount, 0);
    const unpaid = invoices
      .filter((i) => i.status !== 'paid')
      .reduce((s, i) => s + (i.total_amount - i.amount_paid), 0);
    const overdue = invoices.filter((i) => i.status === 'overdue').length;
    return { total, paid, unpaid, overdue };
  }, [invoices]);

  const handleMarkPaid = async (id: number) => {
    setPayingId(id);
    try {
      const res = await payInvoice(id);
      showToast(res.summary);
      await refreshDashboard();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to mark invoice paid');
    } finally {
      setPayingId(null);
    }
  };

  return (
    <div className="space-y-6 pb-16">
      <div>
        <h1 className="text-xl font-semibold tracking-[-0.02em] text-zinc-100">
          Invoicing &amp; GST Billing
        </h1>
        <p className="mt-1 text-xs text-zinc-500">
          Customer tax invoices, CGST/SGST breakdown, payment status, and printable receipts
        </p>
      </div>

      {/* Summary Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 rounded-xl border border-white/[0.07] bg-[#121216] divide-y lg:divide-y-0 lg:divide-x divide-white/[0.06]">
        <div className="p-4">
          <div className="text-[11px] text-zinc-500">Total Invoiced</div>
          <div className="mt-1 font-mono text-lg font-semibold text-zinc-100 tabular-nums">
            ₹{Math.round(stats.total).toLocaleString('en-IN')}
          </div>
        </div>
        <div className="p-4">
          <div className="text-[11px] text-zinc-500">Collected (Paid)</div>
          <div className="mt-1 font-mono text-lg font-semibold text-emerald-400 tabular-nums">
            ₹{Math.round(stats.paid).toLocaleString('en-IN')}
          </div>
        </div>
        <div className="p-4">
          <div className="text-[11px] text-zinc-500">Open Balance</div>
          <div className="mt-1 font-mono text-lg font-semibold text-amber-300 tabular-nums">
            ₹{Math.round(stats.unpaid).toLocaleString('en-IN')}
          </div>
        </div>
        <div className="p-4">
          <div className="text-[11px] text-zinc-500">Overdue Invoices</div>
          <div className="mt-1 font-mono text-lg font-semibold text-rose-400 tabular-nums">
            {stats.overdue}
          </div>
        </div>
      </div>

      {/* Filter Tabs */}
      <div className="inline-flex flex-wrap items-center gap-1 rounded-lg border border-white/[0.07] bg-[#121216] p-1">
        {[
          { id: 'all', label: `All (${invoices.length})` },
          { id: 'posted', label: 'Posted' },
          { id: 'paid', label: 'Paid' },
          { id: 'overdue', label: 'Overdue' },
        ].map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setFilter(t.id as InvFilter)}
            className={`rounded-md px-2.5 py-1 text-xs font-medium cursor-pointer ${
              filter === t.id ? 'bg-white/[0.1] text-zinc-100' : 'text-zinc-400 hover:text-zinc-200'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* Invoices Table */}
      <div className="rounded-xl border border-white/[0.07] bg-[#121216] overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-white/[0.06] text-[11px] font-medium uppercase tracking-[0.06em] text-zinc-500">
                <th className="py-3 pl-4 pr-3">Invoice #</th>
                <th className="py-3 px-3">Customer</th>
                <th className="py-3 px-3">Due Date</th>
                <th className="py-3 px-3 text-right">Tax (CGST+SGST)</th>
                <th className="py-3 px-3 text-right">Total</th>
                <th className="py-3 px-3">Status</th>
                <th className="py-3 pl-3 pr-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/[0.05]">
              {filtered.map((inv) => (
                <tr key={inv.id} className="hover:bg-white/[0.02]">
                  <td className="py-3 pl-4 pr-3 font-mono font-medium text-zinc-100">
                    {inv.invoice_number}
                  </td>
                  <td className="py-3 px-3 text-zinc-200">{inv.customer_name}</td>
                  <td className="py-3 px-3 font-mono text-zinc-400">{inv.due_date}</td>
                  <td className="py-3 px-3 text-right font-mono text-zinc-400 tabular-nums">
                    ₹{(inv.cgst_amount + inv.sgst_amount).toFixed(2)}
                  </td>
                  <td className="py-3 px-3 text-right font-mono font-semibold text-zinc-100 tabular-nums">
                    ₹{inv.total_amount.toLocaleString('en-IN')}
                  </td>
                  <td className="py-3 px-3">
                    <span
                      className={`inline-flex items-center gap-1.5 text-[11px] capitalize ${
                        inv.status === 'paid'
                          ? 'text-emerald-400'
                          : inv.status === 'overdue'
                            ? 'text-rose-400'
                            : 'text-amber-300'
                      }`}
                    >
                      <span
                        className={`h-1.5 w-1.5 rounded-full ${
                          inv.status === 'paid'
                            ? 'bg-emerald-400'
                            : inv.status === 'overdue'
                              ? 'bg-rose-400'
                              : 'bg-amber-400'
                        }`}
                      />
                      {inv.status}
                    </span>
                  </td>
                  <td className="py-3 pl-3 pr-4 text-right">
                    <div className="inline-flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => setPreviewInv(inv)}
                        className="inline-flex items-center gap-1 rounded-md border border-white/[0.08] px-2 py-1 text-[11px] text-zinc-300 hover:bg-white/[0.06] cursor-pointer"
                      >
                        <Printer className="h-3 w-3" />
                        View
                      </button>
                      {inv.status !== 'paid' && (
                        <button
                          type="button"
                          disabled={payingId === inv.id}
                          onClick={() => void handleMarkPaid(inv.id)}
                          className="inline-flex items-center gap-1 rounded-md bg-emerald-500 px-2.5 py-1 text-[11px] font-semibold text-zinc-950 hover:bg-emerald-400 cursor-pointer disabled:opacity-40"
                        >
                          <CheckCircle2 className="h-3 w-3" />
                          Mark Paid
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Printable GST Tax Invoice Preview Modal */}
      {previewInv && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-[2px]">
          <div className="w-full max-w-xl rounded-xl border border-white/[0.1] bg-[#121216] shadow-2xl overflow-hidden">
            <div className="flex items-center justify-between border-b border-white/[0.06] px-5 py-3.5">
              <div className="text-sm font-semibold text-zinc-100">
                Tax Invoice · {previewInv.invoice_number}
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="inline-flex items-center gap-1 rounded-md bg-zinc-100 px-2.5 py-1 text-xs font-semibold text-zinc-950 hover:bg-white cursor-pointer"
                >
                  <Printer className="h-3.5 w-3.5" />
                  Print / PDF
                </button>
                <button
                  type="button"
                  onClick={() => setPreviewInv(null)}
                  className="rounded-md p-1 text-zinc-400 hover:bg-white/[0.06] cursor-pointer"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>

            <div className="p-6 space-y-5 text-xs">
              <div className="flex justify-between">
                <div>
                  <div className="text-base font-bold text-zinc-100">Torus</div>
                  <div className="text-zinc-500">GST Tax Invoice</div>
                </div>
                <div className="text-right font-mono">
                  <div className="text-zinc-100">{previewInv.invoice_number}</div>
                  <div className="text-zinc-500">Due: {previewInv.due_date}</div>
                </div>
              </div>

              <div className="rounded-lg border border-white/[0.06] bg-[#0B0B0E] p-3">
                <div className="text-[10px] uppercase text-zinc-500">Billed To</div>
                <div className="mt-0.5 text-sm font-semibold text-zinc-100">
                  {previewInv.customer_name}
                </div>
              </div>

              <div className="rounded-lg border border-white/[0.06] divide-y divide-white/[0.05]">
                {previewInv.items.map((it, i) => (
                  <div key={i} className="flex justify-between px-3.5 py-2.5">
                    <span className="text-zinc-200">
                      {it.sku_name}{' '}
                      <span className="font-mono text-zinc-500">
                        ({it.qty} {it.unit} × ₹{it.unit_price})
                      </span>
                    </span>
                    <span className="font-mono text-zinc-100 tabular-nums">₹{it.line_total}</span>
                  </div>
                ))}
              </div>

              <div className="space-y-1 text-right font-mono tabular-nums">
                <div className="text-zinc-400">Subtotal: ₹{previewInv.subtotal.toFixed(2)}</div>
                <div className="text-zinc-400">CGST (2.5%): ₹{previewInv.cgst_amount.toFixed(2)}</div>
                <div className="text-zinc-400">SGST (2.5%): ₹{previewInv.sgst_amount.toFixed(2)}</div>
                <div className="pt-1.5 border-t border-white/[0.06] text-base font-bold text-zinc-100">
                  Grand Total: ₹{previewInv.total_amount.toLocaleString('en-IN')}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
