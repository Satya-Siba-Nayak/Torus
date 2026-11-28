'use client';

import React, { useEffect, useState } from 'react';
import { Check, Copy, Loader2, Mail, Phone, RefreshCw } from 'lucide-react';
import { useShop } from '@/components/ShopProvider';

function supplierEmail(name: string): string {
  const slug = name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '')
    .slice(0, 18);
  return `orders@${slug || 'supplier'}.in`;
}

export default function SuppliersRestockPage() {
  const { dashboard, restockGroups, restockLoading, handleGenerateRestock } = useShop();
  const suppliers = dashboard?.suppliers ?? [];
  const [copiedId, setCopiedId] = useState<number | null>(null);

  useEffect(() => {
    if (restockGroups.length === 0 && !restockLoading) {
      void handleGenerateRestock();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const copyMsg = async (supplierId: number, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(supplierId);
      setTimeout(() => setCopiedId(null), 1600);
    } catch {
      // ignore
    }
  };

  return (
    <div className="space-y-6 pb-16">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-[-0.02em] text-zinc-100">
            Suppliers &amp; Restock
          </h1>
          <p className="mt-1 text-xs text-zinc-500">
            Supplier-grouped purchase order drafts and distributor contact directory
          </p>
        </div>

        <button
          type="button"
          disabled={restockLoading}
          onClick={() => void handleGenerateRestock()}
          className="inline-flex items-center gap-1.5 rounded-lg bg-zinc-100 px-3.5 py-2 text-xs font-semibold text-zinc-950 hover:bg-white transition-colors cursor-pointer disabled:opacity-50 self-start sm:self-auto"
        >
          {restockLoading ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
          ) : (
            <RefreshCw className="h-3.5 w-3.5" />
          )}
          Regenerate Orders
        </button>
      </div>

      {/* Purchase Order Drafts */}
      <div className="space-y-4">
        <h2 className="text-[13px] font-medium text-zinc-300">
          Restock Order Drafts ({restockGroups.length})
        </h2>

        {restockGroups.length === 0 ? (
          <div className="rounded-xl border border-white/[0.07] bg-[#121216] p-8 text-center text-xs text-zinc-500">
            {restockLoading
              ? 'Scanning low-stock SKUs across suppliers...'
              : 'All items are above reorder thresholds. No restock orders required right now.'}
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            {restockGroups.map((grp) => {
              const email = supplierEmail(grp.supplier_name);
              return (
                <div
                  key={grp.supplier_id}
                  className="rounded-xl border border-white/[0.07] bg-[#121216] flex flex-col justify-between overflow-hidden"
                >
                  <div>
                    <div className="flex items-start justify-between gap-3 px-4 py-3.5 border-b border-white/[0.06]">
                      <div>
                        <h3 className="text-sm font-semibold text-zinc-100">{grp.supplier_name}</h3>
                        <p className="mt-0.5 font-mono text-[11px] text-zinc-500">
                          {grp.contact_name} · {grp.whatsapp_phone}
                        </p>
                      </div>
                      <div className="text-right font-mono tabular-nums">
                        <div className="text-sm font-semibold text-zinc-100">
                          ~₹{grp.estimated_total.toLocaleString('en-IN')}
                        </div>
                        <div className="text-[10px] text-zinc-500">{grp.items.length} items</div>
                      </div>
                    </div>

                    {/* Line Items */}
                    <div className="divide-y divide-white/[0.05] px-4 py-1">
                      {grp.items.map((item) => (
                        <div
                          key={item.sku_id}
                          className="flex items-center justify-between py-2 text-xs"
                        >
                          <div className="min-w-0 pr-3">
                            <div className="truncate text-zinc-200">{item.sku_name}</div>
                            <div className="font-mono text-[10px] text-zinc-500">
                              Stock {item.current_stock} / min {item.reorder_point} {item.base_unit}
                            </div>
                          </div>
                          <div className="shrink-0 font-mono text-zinc-100 tabular-nums">
                            +{item.order_qty} {item.base_unit}
                          </div>
                        </div>
                      ))}
                    </div>

                    {/* Draft Message */}
                    <div className="px-4 py-3 border-t border-white/[0.06]">
                      <pre className="whitespace-pre-wrap rounded-lg border border-white/[0.06] bg-[#0B0B0E] p-3 font-mono text-[11px] leading-relaxed text-zinc-300">
                        {grp.whatsapp_message}
                      </pre>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 px-4 py-3 border-t border-white/[0.06] bg-[#0F0F13]">
                    <button
                      type="button"
                      onClick={() => void copyMsg(grp.supplier_id, grp.whatsapp_message)}
                      className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg border border-white/[0.08] bg-[#16161C] px-3 py-2 text-xs font-medium text-zinc-200 hover:bg-[#1C1C24] cursor-pointer"
                    >
                      {copiedId === grp.supplier_id ? (
                        <>
                          <Check className="h-3.5 w-3.5 text-emerald-400" />
                          Copied
                        </>
                      ) : (
                        <>
                          <Copy className="h-3.5 w-3.5" />
                          Copy Order
                        </>
                      )}
                    </button>
                    <a
                      href={`mailto:${email}?subject=${encodeURIComponent(`Restock Order — ${grp.supplier_name}`)}&body=${encodeURIComponent(grp.whatsapp_message)}`}
                      className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-zinc-100 px-3 py-2 text-xs font-semibold text-zinc-950 hover:bg-white"
                    >
                      <Mail className="h-3.5 w-3.5" />
                      Email Order
                    </a>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Wholesale Supplier Directory */}
      <div className="rounded-xl border border-white/[0.07] bg-[#121216] overflow-hidden">
        <div className="px-4 py-3 border-b border-white/[0.06]">
          <h2 className="text-[13px] font-medium text-zinc-200">
            Supplier Directory ({suppliers.length})
          </h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-white/[0.06] text-[11px] font-medium uppercase tracking-[0.06em] text-zinc-500">
                <th className="py-2.5 pl-4 pr-3">Distributor</th>
                <th className="py-2.5 px-3">Contact Person</th>
                <th className="py-2.5 px-3">Contact Number</th>
                <th className="py-2.5 px-3">Email</th>
                <th className="py-2.5 pl-3 pr-4 text-right">Lead Time</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/[0.05]">
              {suppliers.map((s) => {
                const email = supplierEmail(s.name);
                return (
                  <tr key={s.id} className="hover:bg-white/[0.02]">
                    <td className="py-3 pl-4 pr-3">
                      <div className="font-medium text-zinc-100">{s.name}</div>
                      <div className="text-[11px] text-zinc-500">{s.category}</div>
                    </td>
                    <td className="py-3 px-3 text-zinc-300">{s.contact_name}</td>
                    <td className="py-3 px-3 font-mono text-zinc-300">
                      <a
                        href={`tel:${s.whatsapp_phone}`}
                        className="inline-flex items-center gap-1.5 hover:text-zinc-100"
                      >
                        <Phone className="h-3 w-3 text-zinc-500" />
                        {s.whatsapp_phone}
                      </a>
                    </td>
                    <td className="py-3 px-3 font-mono text-zinc-400">
                      <a href={`mailto:${email}`} className="hover:text-zinc-200">
                        {email}
                      </a>
                    </td>
                    <td className="py-3 pl-3 pr-4 text-right font-mono text-zinc-300 tabular-nums">
                      {s.lead_time_days}d
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
