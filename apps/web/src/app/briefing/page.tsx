'use client';

import React, { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { Loader2, Play, RefreshCw, Square } from 'lucide-react';
import { useShop } from '@/components/ShopProvider';
import { speakText } from '@/lib/api';

export default function MorningBriefingPage() {
  const { briefing, briefingLoading, handleRunBriefing } = useShop();
  const [speaking, setSpeaking] = useState(false);
  const stopRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    if (!briefing && !briefingLoading) {
      void handleRunBriefing();
    }
    return () => {
      stopRef.current?.();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const toggleAudio = async () => {
    if (speaking) {
      stopRef.current?.();
      stopRef.current = null;
      setSpeaking(false);
      return;
    }
    const active = briefing ?? (await handleRunBriefing());
    if (!active) return;
    setSpeaking(true);
    stopRef.current = speakText(active.spoken_script, active.audio_base64, () => {
      setSpeaking(false);
      stopRef.current = null;
    });
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-[-0.02em] text-zinc-100">
            Morning Galla Briefing
          </h1>
          <p className="mt-1 text-xs text-zinc-500">
            &ldquo;Aaj kya dhyan rakhna hai?&rdquo; — Daily FEFO expiry radar, reorder queue &amp;
            dead-stock capital report
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={briefingLoading}
            onClick={() => void handleRunBriefing()}
            className="inline-flex items-center gap-1.5 rounded-lg border border-white/[0.08] bg-[#121216] px-3 py-2 text-xs font-medium text-zinc-200 hover:bg-[#17171C] cursor-pointer disabled:opacity-50"
          >
            {briefingLoading ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <RefreshCw className="h-3.5 w-3.5" />
            )}
            Refresh
          </button>

          <button
            type="button"
            disabled={briefingLoading}
            onClick={() => void toggleAudio()}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold transition-colors cursor-pointer ${
              speaking
                ? 'bg-rose-500 text-zinc-950 hover:bg-rose-400'
                : 'bg-zinc-100 text-zinc-950 hover:bg-white'
            }`}
          >
            {speaking ? <Square className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
            {speaking ? 'Stop Briefing' : 'Play TTS Audio'}
          </button>
        </div>
      </div>

      {!briefing ? (
        <div className="rounded-xl border border-white/[0.07] bg-[#121216] p-10 text-center text-xs text-zinc-500">
          {briefingLoading
            ? 'Querying inventory_mcp & billing_khata_mcp...'
            : 'Click Refresh to generate your Morning Galla Briefing.'}
        </div>
      ) : (
        <>
          {/* Spoken Executive Script */}
          <div className="rounded-xl border border-white/[0.08] bg-[#121216] p-5 flex flex-col sm:flex-row sm:items-start justify-between gap-4">
            <div className="space-y-1.5 max-w-2xl">
              <div className="font-mono text-[10px] uppercase tracking-wider text-zinc-500">
                Spoken Hinglish Summary ·{' '}
                {briefing.tts_provider === 'sarvam_bulbul_v4_flash'
                  ? 'Sarvam Bulbul v4 Flash'
                  : 'Browser Web Speech TTS'}
              </div>
              <p className="text-[13px] leading-relaxed text-zinc-200">{briefing.spoken_script}</p>
            </div>
            <div className="shrink-0 sm:text-right border-t sm:border-t-0 pt-3 sm:pt-0 border-white/[0.06]">
              <div className="text-[11px] text-zinc-500">Total Khata Due</div>
              <div className="mt-1 font-mono text-xl font-semibold text-zinc-100 tabular-nums">
                ₹{briefing.total_khata_outstanding.toLocaleString('en-IN')}
              </div>
            </div>
          </div>

          {/* 3-Column Structured Report */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
            {/* Expiring Tomorrow */}
            <div className="rounded-xl border border-white/[0.07] bg-[#121216] overflow-hidden">
              <div className="flex items-center justify-between px-4 py-3 border-b border-white/[0.06]">
                <div className="flex items-center gap-2">
                  <span className="h-1.5 w-1.5 rounded-full bg-amber-400" />
                  <h2 className="text-[13px] font-medium text-zinc-200">
                    Expiring Tomorrow ({briefing.expiring_tomorrow.length})
                  </h2>
                </div>
                <span className="font-mono text-xs text-amber-300 tabular-nums">
                  ₹
                  {briefing.expiring_tomorrow
                    .reduce((s, e) => s + e.value_at_risk, 0)
                    .toLocaleString('en-IN')}
                </span>
              </div>
              <div className="divide-y divide-white/[0.05]">
                {briefing.expiring_tomorrow.map((e) => (
                  <div
                    key={`${e.sku_id}-${e.batch_code}`}
                    className="flex items-center justify-between px-4 py-3 text-xs"
                  >
                    <div className="min-w-0 pr-2">
                      <div className="truncate font-medium text-zinc-200">{e.sku_name}</div>
                      <div className="font-mono text-[10px] text-zinc-500">
                        {e.batch_code} · Exp {e.expiry_date}
                      </div>
                    </div>
                    <div className="shrink-0 text-right font-mono tabular-nums">
                      <div className="text-amber-300">
                        {e.qty_remaining} {e.base_unit}
                      </div>
                      <div className="text-[10px] text-zinc-500">₹{e.value_at_risk}</div>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Low Stock */}
            <div className="rounded-xl border border-white/[0.07] bg-[#121216] overflow-hidden">
              <div className="flex items-center justify-between px-4 py-3 border-b border-white/[0.06]">
                <div className="flex items-center gap-2">
                  <span className="h-1.5 w-1.5 rounded-full bg-rose-400" />
                  <h2 className="text-[13px] font-medium text-zinc-200">
                    Low Stock ({briefing.low_stock.length})
                  </h2>
                </div>
                <Link
                  href="/restock"
                  className="text-xs text-zinc-400 hover:text-zinc-100 transition-colors"
                >
                  Restock →
                </Link>
              </div>
              <div className="divide-y divide-white/[0.05]">
                {briefing.low_stock.map((l) => (
                  <div
                    key={l.sku_id}
                    className="flex items-center justify-between px-4 py-3 text-xs"
                  >
                    <div className="min-w-0 pr-2">
                      <div className="truncate font-medium text-zinc-200">{l.sku_name}</div>
                      <div className="truncate text-[11px] text-zinc-500">{l.supplier_name}</div>
                    </div>
                    <div className="shrink-0 font-mono tabular-nums text-rose-400">
                      {l.total_stock}/{l.reorder_point}{' '}
                      <span className="text-[10px] text-zinc-500">{l.base_unit}</span>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Dead Stock */}
            <div className="rounded-xl border border-white/[0.07] bg-[#121216] overflow-hidden">
              <div className="flex items-center justify-between px-4 py-3 border-b border-white/[0.06]">
                <div className="flex items-center gap-2">
                  <span className="h-1.5 w-1.5 rounded-full bg-zinc-400" />
                  <h2 className="text-[13px] font-medium text-zinc-200">
                    30-Day Dead Stock ({briefing.dead_stock.length})
                  </h2>
                </div>
                <span className="font-mono text-xs text-zinc-400 tabular-nums">
                  ₹
                  {briefing.dead_stock
                    .reduce((s, d) => s + d.tied_up_capital, 0)
                    .toLocaleString('en-IN')}{' '}
                  locked
                </span>
              </div>
              <div className="divide-y divide-white/[0.05]">
                {briefing.dead_stock.map((d) => (
                  <div
                    key={d.sku_id}
                    className="flex items-center justify-between px-4 py-3 text-xs"
                  >
                    <div className="min-w-0 pr-2">
                      <div className="truncate font-medium text-zinc-200">{d.sku_name}</div>
                      <div className="font-mono text-[10px] text-zinc-500">
                        Idle {d.days_since_last_sale}d · {d.total_stock} {d.base_unit}
                      </div>
                    </div>
                    <div className="shrink-0 font-mono text-zinc-200 tabular-nums">
                      ₹{d.tied_up_capital.toLocaleString('en-IN')}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
