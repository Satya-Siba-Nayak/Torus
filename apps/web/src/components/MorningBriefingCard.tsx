'use client';

import React, { useRef, useState } from 'react';
import {
  AlertCircle,
  Clock,
  Flame,
  PackageMinus,
  Play,
  RefreshCw,
  Square,
  Sunrise,
} from 'lucide-react';
import type { MorningBriefingPayload } from '@torus/shared';
import { speakText } from '@/lib/api';

interface MorningBriefingCardProps {
  briefing: MorningBriefingPayload | null;
  loading: boolean;
  onRunBriefing: () => Promise<MorningBriefingPayload | null>;
  onTriggerRestock: () => void;
}

export function MorningBriefingCard({
  briefing,
  loading,
  onRunBriefing,
  onTriggerRestock,
}: MorningBriefingCardProps) {
  const [speaking, setSpeaking] = useState(false);
  const stopAudioRef = useRef<(() => void) | null>(null);

  const togglePlayback = async () => {
    if (speaking) {
      stopAudioRef.current?.();
      stopAudioRef.current = null;
      setSpeaking(false);
      return;
    }
    const active = briefing ?? (await onRunBriefing());
    if (!active) return;
    setSpeaking(true);
    stopAudioRef.current = speakText(active.spoken_script, active.audio_base64, () => {
      setSpeaking(false);
      stopAudioRef.current = null;
    });
  };

  return (
    <section className="rounded-2xl border border-zinc-800/90 bg-[#111114] p-4 sm:p-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-zinc-800/80 pb-3.5">
        <div className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-amber-500/15 text-amber-400 border border-amber-500/30">
            <Sunrise className="h-5 w-5" />
          </div>
          <div>
            <h2 className="text-sm font-semibold text-zinc-100">
              Morning Galla Briefing · &ldquo;Aaj kya dhyan rakhna hai?&rdquo;
            </h2>
            <p className="text-xs text-zinc-400">
              Proactive FEFO expiry radar, low-stock alerts &amp; 30-day dead-stock capital lock
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={loading}
            onClick={() => void onRunBriefing()}
            className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-700 bg-zinc-900 px-3 py-1.5 text-xs font-medium text-zinc-200 hover:border-zinc-500 cursor-pointer disabled:opacity-50"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            {briefing ? 'Refresh Briefing' : 'Run Briefing'}
          </button>
          <button
            type="button"
            disabled={loading}
            onClick={() => void togglePlayback()}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition cursor-pointer ${
              speaking
                ? 'bg-rose-500 text-zinc-950 hover:bg-rose-400'
                : 'bg-amber-400 text-zinc-950 hover:bg-amber-300'
            }`}
          >
            {speaking ? <Square className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
            {speaking ? 'Stop Audio' : 'Play TTS Briefing'}
          </button>
        </div>
      </div>

      {!briefing ? (
        <div className="py-6 text-center text-xs text-zinc-400">
          Click <span className="text-amber-300 font-medium">Run Briefing</span> or say{' '}
          <span className="font-mono text-zinc-200">&ldquo;Aaj kya dhyan rakhna hai?&rdquo;</span> to
          invoke <code className="text-cyan-400">inventory_mcp.get_morning_briefing_data</code>.
        </div>
      ) : (
        <div className="mt-4 space-y-4">
          {/* Spoken Script Banner */}
          <div className="rounded-xl border border-amber-500/25 bg-zinc-950/70 p-3 text-xs leading-relaxed text-zinc-200 flex items-start justify-between gap-3">
            <div>
              <span className="font-mono text-[10px] uppercase tracking-wider text-amber-400 block mb-1">
                Spoken Hinglish Script ({briefing.tts_provider === 'sarvam_bulbul_v4_flash' ? 'Sarvam Bulbul v4 Flash' : 'Browser Web Speech TTS'})
              </span>
              {briefing.spoken_script}
            </div>
            <div className="shrink-0 text-right tabular-nums">
              <div className="text-[10px] uppercase text-zinc-500">Khata Due</div>
              <div className="font-mono text-sm font-bold text-amber-300">
                ₹{briefing.total_khata_outstanding.toLocaleString('en-IN')}
              </div>
            </div>
          </div>

          {/* 3-Column Intelligence Grid */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            {/* Column 1: Expiring Tomorrow */}
            <div className="rounded-xl border border-amber-500/30 bg-amber-950/10 p-3.5">
              <div className="flex items-center justify-between mb-2.5">
                <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-amber-300">
                  <Clock className="h-3.5 w-3.5" />
                  Expiring Tomorrow ({briefing.expiring_tomorrow.length})
                </span>
                <span className="font-mono text-[11px] text-amber-400 tabular-nums">
                  ₹
                  {briefing.expiring_tomorrow
                    .reduce((s, e) => s + e.value_at_risk, 0)
                    .toLocaleString('en-IN')}{' '}
                  at risk
                </span>
              </div>
              <div className="space-y-2">
                {briefing.expiring_tomorrow.length === 0 ? (
                  <p className="text-xs text-zinc-500">All clear — no batches expiring tomorrow.</p>
                ) : (
                  briefing.expiring_tomorrow.map((item) => (
                    <div
                      key={`${item.sku_id}-${item.batch_code}`}
                      className="flex items-center justify-between rounded-lg bg-zinc-950/80 border border-amber-500/20 px-2.5 py-2 text-xs"
                    >
                      <div className="min-w-0 pr-2">
                        <div className="truncate font-medium text-zinc-100">{item.sku_name}</div>
                        <div className="font-mono text-[10px] text-amber-400">
                          {item.batch_code} · Exp {item.expiry_date}
                        </div>
                      </div>
                      <div className="shrink-0 text-right tabular-nums">
                        <div className="font-mono font-semibold text-amber-300">
                          {item.qty_remaining} {item.base_unit}
                        </div>
                        <div className="font-mono text-[10px] text-zinc-400">
                          ₹{item.value_at_risk}
                        </div>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>

            {/* Column 2: Low Stock Alerts */}
            <div className="rounded-xl border border-rose-500/30 bg-rose-950/10 p-3.5">
              <div className="flex items-center justify-between mb-2.5">
                <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-rose-300">
                  <AlertCircle className="h-3.5 w-3.5" />
                  Low Stock ({briefing.low_stock.length})
                </span>
                <button
                  type="button"
                  onClick={onTriggerRestock}
                  className="font-mono text-[10px] text-emerald-400 hover:text-emerald-300 underline underline-offset-2 cursor-pointer"
                >
                  WhatsApp Order →
                </button>
              </div>
              <div className="space-y-2 max-h-44 overflow-y-auto pr-1">
                {briefing.low_stock.map((item) => (
                  <div
                    key={item.sku_id}
                    className="flex items-center justify-between rounded-lg bg-zinc-950/80 border border-rose-500/20 px-2.5 py-2 text-xs"
                  >
                    <div className="min-w-0 pr-2">
                      <div className="truncate font-medium text-zinc-100">{item.sku_name}</div>
                      <div className="truncate text-[10px] text-zinc-500">{item.supplier_name}</div>
                    </div>
                    <div className="shrink-0 text-right font-mono tabular-nums">
                      <span className="font-semibold text-rose-300">
                        {item.total_stock}
                      </span>
                      <span className="text-zinc-500 text-[10px]">
                        /{item.reorder_point} {item.base_unit}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Column 3: 30-Day Dead Stock */}
            <div className="rounded-xl border border-zinc-800 bg-zinc-950/60 p-3.5">
              <div className="flex items-center justify-between mb-2.5">
                <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-zinc-200">
                  <PackageMinus className="h-3.5 w-3.5 text-zinc-400" />
                  30-Day Dead Stock ({briefing.dead_stock.length})
                </span>
                <span className="inline-flex items-center gap-1 font-mono text-[11px] text-rose-400 tabular-nums">
                  <Flame className="h-3 w-3" />₹
                  {briefing.dead_stock
                    .reduce((s, d) => s + d.tied_up_capital, 0)
                    .toLocaleString('en-IN')}{' '}
                  locked
                </span>
              </div>
              <div className="space-y-2">
                {briefing.dead_stock.map((item) => (
                  <div
                    key={item.sku_id}
                    className="flex items-center justify-between rounded-lg bg-zinc-900/70 border border-zinc-800 px-2.5 py-2 text-xs"
                  >
                    <div className="min-w-0 pr-2">
                      <div className="truncate font-medium text-zinc-200">{item.sku_name}</div>
                      <div className="font-mono text-[10px] text-zinc-500">
                        Idle {item.days_since_last_sale} days · {item.total_stock} {item.base_unit}
                      </div>
                    </div>
                    <div className="shrink-0 font-mono text-xs font-semibold text-zinc-300 tabular-nums">
                      ₹{item.tied_up_capital.toLocaleString('en-IN')}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
