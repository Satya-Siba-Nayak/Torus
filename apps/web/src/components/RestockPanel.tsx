'use client';

import React, { useState } from 'react';
import { Check, Copy, ExternalLink, Loader2, MessageSquare, Truck } from 'lucide-react';
import type { RestockOrderGroup } from '@torus/shared';

interface RestockPanelProps {
  groups: RestockOrderGroup[];
  loading: boolean;
  onGenerate: () => Promise<void>;
}

export function RestockPanel({ groups, loading, onGenerate }: RestockPanelProps) {
  const [copiedId, setCopiedId] = useState<number | null>(null);

  const handleCopy = async (supplierId: number, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(supplierId);
      setTimeout(() => setCopiedId(null), 1800);
    } catch {
      // ignore
    }
  };

  return (
    <section className="rounded-2xl border border-zinc-800/90 bg-[#111114] p-4 sm:p-5 space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-zinc-800/80 pb-3.5">
        <div className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-500/15 text-emerald-400 border border-emerald-500/30">
            <Truck className="h-5 w-5" />
          </div>
          <div>
            <h2 className="text-sm font-semibold text-zinc-100">
              1-Voice-Command Supplier-Grouped WhatsApp Restock
            </h2>
            <p className="text-xs text-zinc-400">
              Say &ldquo;WhatsApp restock order bana do&rdquo; or click below to invoke{' '}
              <code className="text-emerald-400">restock_mcp.generate_whatsapp_restock_orders</code>
            </p>
          </div>
        </div>

        <button
          type="button"
          disabled={loading}
          onClick={() => void onGenerate()}
          className="inline-flex items-center gap-2 rounded-xl bg-emerald-500 px-4 py-2 text-xs font-semibold text-zinc-950 hover:bg-emerald-400 cursor-pointer disabled:opacity-50"
        >
          {loading ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
          ) : (
            <MessageSquare className="h-3.5 w-3.5" />
          )}
          Generate Supplier WhatsApp Orders
        </button>
      </div>

      {groups.length === 0 ? (
        <div className="py-8 text-center text-xs text-zinc-400">
          Click <span className="text-emerald-400 font-medium">Generate Supplier WhatsApp Orders</span>{' '}
          to scan all SKUs below reorder point and bundle Hinglish WhatsApp drafts per distributor.
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {groups.map((grp) => (
            <div
              key={grp.supplier_id}
              className="rounded-xl border border-zinc-800 bg-zinc-950/80 p-4 flex flex-col justify-between gap-3"
            >
              <div className="space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-semibold text-zinc-100">{grp.supplier_name}</h3>
                    <p className="font-mono text-[11px] text-zinc-500">
                      {grp.contact_name} · {grp.whatsapp_phone}
                    </p>
                  </div>
                  <div className="text-right tabular-nums">
                    <div className="font-mono text-sm font-bold text-emerald-400">
                      ~₹{grp.estimated_total.toLocaleString('en-IN')}
                    </div>
                    <div className="text-[10px] text-zinc-500">{grp.items.length} low-stock SKUs</div>
                  </div>
                </div>

                {/* WhatsApp message bubble preview */}
                <pre className="whitespace-pre-wrap rounded-xl border border-emerald-500/25 bg-[#0b1f17] p-3 font-mono text-[11px] leading-relaxed text-emerald-100">
                  {grp.whatsapp_message}
                </pre>
              </div>

              <div className="flex items-center gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => void handleCopy(grp.supplier_id, grp.whatsapp_message)}
                  className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg border border-zinc-700 bg-zinc-900 px-3 py-2 text-xs font-medium text-zinc-200 hover:border-zinc-500 cursor-pointer"
                >
                  {copiedId === grp.supplier_id ? (
                    <>
                      <Check className="h-3.5 w-3.5 text-emerald-400" />
                      Copied!
                    </>
                  ) : (
                    <>
                      <Copy className="h-3.5 w-3.5" />
                      Copy Message
                    </>
                  )}
                </button>
                <a
                  href={grp.whatsapp_url}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-emerald-500 px-3 py-2 text-xs font-semibold text-zinc-950 hover:bg-emerald-400"
                >
                  <ExternalLink className="h-3.5 w-3.5" />
                  Open WhatsApp
                </a>
              </div>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
