'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import {
  AlertTriangle,
  ArrowUp,
  Check,
  Copy,
  FileScan,
  Info,
  Loader2,
  Mic,
  Phone,
  Play,
  RotateCcw,
  SlidersHorizontal,
  Square,
  Terminal,
  Trash2,
  Volume2,
  X,
} from 'lucide-react';
import type {
  ModelTelemetry,
  MorningBriefingPayload,
  RestockOrderGroup,
  VoiceCommandResponse,
} from '@torus/shared';
import { FluidVoiceCanvas } from '@/components/FluidVoiceCanvas';
import { useShop, type ChatMessage } from '@/components/ShopProvider';
import { loadStoredKeys, speakText, syncAiSettings } from '@/lib/api';
import { useLocalUserName, useTimeGreeting } from '@/lib/user-prefs';
import {
  formatDurationClock,
  useGlobalVoiceShortcut,
  useVoicePrefs,
} from '@/lib/voice-prefs';

function ModelTelemetryInfoBadge({
  telemetry,
  providerFallback,
}: {
  telemetry?: ModelTelemetry;
  providerFallback?: string;
}) {
  const [open, setOpen] = useState(false);
  const modelLabel = telemetry?.modelUsed || providerFallback || 'Torus Fast';
  const didFailover = Boolean(telemetry?.didFailover);

  return (
    <div
      className="relative inline-flex items-center"
      onMouseEnter={() => setOpen(true)}
      onMouseLeave={() => setOpen(false)}
    >
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-label="Inspect AI model & failover info"
        className={`inline-flex items-center gap-1 rounded-full px-1.5 py-0.5 text-[10px] transition-colors cursor-pointer ${
          didFailover
            ? 'bg-amber-500/15 text-amber-600 dark:text-amber-300'
            : 'text-[var(--text-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]'
        }`}
      >
        <Info className="h-3 w-3" />
        {didFailover && <span className="font-medium">Switched</span>}
      </button>

      {open && (
        <div className="torus-keep-dark absolute left-0 top-6 z-30 w-72 rounded-xl border p-3 shadow-2xl text-[11px] space-y-2">
          <div className="flex items-center justify-between gap-2">
            <span className="font-semibold text-white">Model Used</span>
            <span className="font-mono text-[10px] text-emerald-300 truncate max-w-[170px]">
              {modelLabel}
            </span>
          </div>
          {telemetry?.keySlot && (
            <div className="flex items-center justify-between text-[10px] opacity-80">
              <span>Key Pool Slot</span>
              <span className="font-mono">{telemetry.keySlot}</span>
            </div>
          )}
          {didFailover && telemetry?.failoverSummary && (
            <div className="rounded-lg bg-amber-500/15 border border-amber-400/30 px-2.5 py-1.5 text-[10px] text-amber-200 leading-snug">
              <strong>Auto-Failover:</strong> {telemetry.failoverSummary}
            </div>
          )}
          {telemetry?.attempts && telemetry.attempts.length > 0 && (
            <div className="space-y-1 pt-1 border-t border-white/15">
              <div className="text-[9px] uppercase tracking-wider opacity-65">Attempt Trace</div>
              {telemetry.attempts.map((a, idx) => (
                <div
                  key={idx}
                  className="flex items-center justify-between gap-2 font-mono text-[10px]"
                >
                  <span className="truncate">
                    <span className={a.status === 'ok' ? 'text-emerald-300' : 'text-rose-300'}>
                      {a.status === 'ok' ? '✓' : '✕'}
                    </span>{' '}
                    {a.model}
                  </span>
                  <span className="shrink-0 opacity-75">
                    {a.status === 'ok' ? `${a.latencyMs}ms` : a.reason || 'failed'}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

const SUGGESTION_PILLS = [
  {
    label: 'Daily Briefing',
    prompt: 'Aaj kya dhyan rakhna hai?',
  },
  {
    label: 'Credit Sale (Fresh Batch)',
    prompt:
      'Sharma ji ko teen nahi do aaj wala Amul doodh aur ek darjan ande khate mein likh do',
  },
  {
    label: 'Mixed Units Cash Sale',
    prompt: '2 paav basmati chawal aur 1 patta Clinic Plus shampoo cash',
  },
  {
    label: 'Check Milk Stock',
    prompt: 'Amul doodh kitna bacha hai?',
  },
  {
    label: 'Draft Restock Orders',
    prompt: 'WhatsApp restock order bana do',
  },
  {
    label: 'Undo Last Entry',
    prompt: 'Last entry undo kar do',
  },
];

function InlineBriefingCard({
  briefing,
  onTriggerRestock,
}: {
  briefing: MorningBriefingPayload;
  onTriggerRestock: () => void;
}) {
  const [speaking, setSpeaking] = useState(false);
  const stopRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    return () => {
      stopRef.current?.();
    };
  }, []);

  const togglePlay = () => {
    if (speaking) {
      stopRef.current?.();
      stopRef.current = null;
      setSpeaking(false);
      return;
    }
    setSpeaking(true);
    stopRef.current = speakText(briefing.spoken_script, briefing.audio_base64, () => {
      setSpeaking(false);
      stopRef.current = null;
    });
  };

  const riskValue = briefing.expiring_tomorrow.reduce((s, e) => s + e.value_at_risk, 0);
  const deadCapital = briefing.dead_stock.reduce((s, d) => s + d.tied_up_capital, 0);

  return (
    <div className="mt-3 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 border-b border-[var(--border-hairline)]">
        <div>
          <div className="text-xs font-semibold text-[var(--text-primary)]">Daily Briefing</div>
          <div className="text-[11px] text-zinc-500">
            {briefing.expiring_tomorrow.length} expiring tomorrow · {briefing.low_stock.length} low
            stock · ₹{briefing.total_khata_outstanding.toLocaleString('en-IN')} receivables
          </div>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={togglePlay}
            className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-[11px] font-medium transition-colors cursor-pointer ${
              speaking
                ? 'bg-rose-500 text-zinc-950'
                : 'bg-zinc-100 text-zinc-950 hover:bg-white'
            }`}
          >
            {speaking ? <Square className="h-3 w-3" /> : <Play className="h-3 w-3" />}
            {speaking ? 'Stop Audio' : 'Listen'}
          </button>
          <button
            type="button"
            onClick={onTriggerRestock}
            className="rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-elevated)] px-2.5 py-1.5 text-[11px] text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] cursor-pointer"
          >
            Draft Restock
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 divide-y sm:divide-y-0 sm:divide-x divide-[var(--border-hairline)]">
        {/* Expiring Tomorrow */}
        <div className="p-3.5 space-y-2">
          <div className="flex items-center justify-between text-[11px]">
            <span className="inline-flex items-center gap-1.5 font-medium text-amber-300">
              <span className="h-1.5 w-1.5 rounded-full bg-amber-400" />
              Expiring Tomorrow
            </span>
            <span className="font-mono text-zinc-500 tabular-nums">₹{riskValue}</span>
          </div>
          <div className="space-y-1.5">
            {briefing.expiring_tomorrow.map((e) => (
              <div
                key={`${e.sku_id}-${e.batch_code}`}
                className="flex items-center justify-between text-xs"
              >
                <span className="truncate pr-2 text-[var(--text-secondary)]">
                  {e.sku_name.split(' ').slice(0, 3).join(' ')}
                </span>
                <span className="shrink-0 font-mono text-amber-300 tabular-nums">
                  {e.qty_remaining} {e.base_unit}
                </span>
              </div>
            ))}
          </div>
        </div>

        {/* Low Stock */}
        <div className="p-3.5 space-y-2">
          <div className="flex items-center justify-between text-[11px]">
            <span className="inline-flex items-center gap-1.5 font-medium text-rose-400">
              <span className="h-1.5 w-1.5 rounded-full bg-rose-400" />
              Low Stock ({briefing.low_stock.length})
            </span>
            <Link href="/inventory" className="text-zinc-500 hover:text-[var(--text-secondary)]">
              View →
            </Link>
          </div>
          <div className="space-y-1.5">
            {briefing.low_stock.slice(0, 4).map((l) => (
              <div key={l.sku_id} className="flex items-center justify-between text-xs">
                <span className="truncate pr-2 text-[var(--text-secondary)]">
                  {l.sku_name.split(' ').slice(0, 3).join(' ')}
                </span>
                <span className="shrink-0 font-mono text-rose-400 tabular-nums">
                  {l.total_stock}/{l.reorder_point}
                </span>
              </div>
            ))}
          </div>
        </div>

        {/* Dead Stock */}
        <div className="p-3.5 space-y-2">
          <div className="flex items-center justify-between text-[11px]">
            <span className="inline-flex items-center gap-1.5 font-medium text-[var(--text-secondary)]">
              <span className="h-1.5 w-1.5 rounded-full bg-zinc-500" />
              Dead Stock (30d+)
            </span>
            <span className="font-mono text-zinc-500 tabular-nums">
              ₹{deadCapital.toLocaleString('en-IN')}
            </span>
          </div>
          <div className="space-y-1.5">
            {briefing.dead_stock.map((d) => (
              <div key={d.sku_id} className="flex items-center justify-between text-xs">
                <span className="truncate pr-2 text-[var(--text-secondary)]">
                  {d.sku_name.split(' ').slice(0, 3).join(' ')}
                </span>
                <span className="shrink-0 font-mono text-[var(--text-secondary)] tabular-nums">
                  {d.days_since_last_sale}d idle
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

function InlineRestockCards({ groups }: { groups: RestockOrderGroup[] }) {
  const [copiedId, setCopiedId] = useState<number | null>(null);

  const copy = async (id: number, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      setTimeout(() => setCopiedId(null), 1500);
    } catch {
      // ignore
    }
  };

  return (
    <div className="mt-3 grid grid-cols-1 sm:grid-cols-2 gap-3">
      {groups.map((g) => (
        <div
          key={g.supplier_id}
          className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-3.5 flex flex-col justify-between gap-3"
        >
          <div>
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <div className="text-xs font-semibold text-[var(--text-primary)] truncate">
                  {g.supplier_name}
                </div>
                <div className="font-mono text-[10px] text-zinc-500">
                  {g.items.length} low-stock SKUs
                </div>
              </div>
              <span className="font-mono text-xs font-semibold text-[var(--text-primary)] tabular-nums">
                ~₹{g.estimated_total.toLocaleString('en-IN')}
              </span>
            </div>
            <pre className="mt-2.5 whitespace-pre-wrap rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-input)] p-2.5 font-mono text-[10px] leading-relaxed text-[var(--text-secondary)] max-h-40 overflow-y-auto">
              {g.whatsapp_message}
            </pre>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => void copy(g.supplier_id, g.whatsapp_message)}
              className="inline-flex flex-1 items-center justify-center gap-1 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-elevated)] px-2.5 py-1.5 text-[11px] text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] cursor-pointer"
            >
              {copiedId === g.supplier_id ? (
                <>
                  <Check className="h-3 w-3 text-emerald-400" />
                  Copied
                </>
              ) : (
                <>
                  <Copy className="h-3 w-3" />
                  Copy Order
                </>
              )}
            </button>
            <a
              href={`tel:${g.whatsapp_phone}`}
              className="inline-flex flex-1 items-center justify-center gap-1 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-elevated)] px-2.5 py-1.5 text-[11px] font-medium text-[var(--text-primary)] hover:bg-[var(--bg-hover)]"
            >
              <Phone className="h-3 w-3 text-[var(--text-secondary)]" />
              {g.whatsapp_phone}
            </a>
          </div>
        </div>
      ))}
    </div>
  );
}

function InlineConfirmationCard({
  res,
  busy,
  onUndo,
}: {
  res: VoiceCommandResponse;
  busy: boolean;
  onUndo: (txId?: number) => Promise<void>;
}) {
  const card = res.confirmationCard;
  if (!card) return null;
  const hasAmber = card.confidenceFlags.some((f) => f.severity === 'amber');

  return (
    <div className="mt-3 relative overflow-hidden rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)]">
      <div className="h-[2px] w-full bg-white/[0.04]">
        <div
          className={`animate-confirm-progress h-full ${
            hasAmber ? 'bg-amber-400' : 'bg-emerald-400'
          }`}
        />
      </div>

      <div className="p-3.5 space-y-3">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <div className="flex items-center gap-2">
              {hasAmber ? (
                <AlertTriangle className="h-3.5 w-3.5 text-amber-400 shrink-0" />
              ) : (
                <Check className="h-3.5 w-3.5 text-emerald-400 shrink-0" />
              )}
              <span className="text-xs font-semibold text-[var(--text-primary)] tabular-nums">{card.title}</span>
            </div>
            <p className="mt-0.5 text-[11px] text-[var(--text-secondary)]">{card.subtitle}</p>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => speakText(res.spokenReply)}
              className="inline-flex items-center gap-1 rounded-md border border-[var(--border-hairline)] bg-[var(--bg-elevated)] px-2 py-1 text-[11px] text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] cursor-pointer"
            >
              <Volume2 className="h-3 w-3" />
              Speak
            </button>
            {card.canUndo && (
              <button
                type="button"
                disabled={busy}
                onClick={() => void onUndo(card.transactionId)}
                className="inline-flex items-center gap-1 rounded-md border border-rose-500/30 bg-rose-500/10 px-2 py-1 text-[11px] font-medium text-rose-300 hover:bg-rose-500/20 cursor-pointer"
              >
                <RotateCcw className="h-3 w-3" />
                Undo
              </button>
            )}
          </div>
        </div>

        {card.items && card.items.length > 0 && (
          <div className="rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-input)] divide-y divide-[var(--border-hairline)]">
            {card.items.map((item, idx) => (
              <div
                key={`${item.sku_id}-${idx}`}
                className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 text-xs"
              >
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="font-mono text-[var(--text-secondary)] tabular-nums">
                    {item.qty} {item.unit}
                  </span>
                  <span className="text-[var(--text-primary)] font-medium">{item.sku_name}</span>
                  {item.batch_deductions?.map((bd) => (
                    <span
                      key={bd.batch_id}
                      className={`rounded px-1.5 py-0.5 font-mono text-[10px] ${
                        bd.strategy === 'NEWEST_OVERRIDE'
                          ? 'bg-amber-500/15 text-amber-300'
                          : 'bg-white/[0.05] text-[var(--text-secondary)]'
                      }`}
                    >
                      {bd.strategy === 'NEWEST_OVERRIDE' ? 'NEWEST' : 'FEFO'} · {bd.batch_code}
                    </span>
                  ))}
                </div>
                <span className="font-mono text-[var(--text-primary)] tabular-nums">₹{item.line_total}</span>
              </div>
            ))}
          </div>
        )}

        {card.confidenceFlags.length > 0 && (
          <div className="flex flex-wrap gap-1.5">
            {card.confidenceFlags.map((flag, i) => (
              <span
                key={`${flag.field}-${i}`}
                className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[11px] ${
                  flag.severity === 'amber'
                    ? 'border border-amber-500/35 bg-amber-500/10 text-amber-200'
                    : 'border border-[var(--border-hairline)] bg-white/[0.03] text-[var(--text-secondary)]'
                }`}
              >
                <span className="font-medium">{flag.label}:</span> {flag.value}
              </span>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

function InlineQueryCard({ res }: { res: VoiceCommandResponse }) {
  const q = res.queryData;
  if (!q) return null;

  if (q.kind === 'customer_history' && q.customer) {
    const cust = q.customer;
    const invoices = q.invoices ?? [];
    const orders = q.salesOrders ?? [];
    const txs = q.transactions ?? [];

    return (
      <div className="mt-3 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] overflow-hidden">
        <div className="flex items-center justify-between px-3.5 py-2.5 border-b border-[var(--border-hairline)] text-xs">
          <div>
            <span className="font-semibold text-[var(--text-primary)]">{cust.name}</span>
            <span className="ml-2 font-mono text-amber-300 tabular-nums">
              ₹{cust.khata_balance.toLocaleString('en-IN')} due
            </span>
          </div>
          <Link href="/crm" className="text-[11px] text-[var(--text-secondary)] hover:text-[var(--text-primary)]">
            Open Customer →
          </Link>
        </div>

        <div className="divide-y divide-[var(--border-hairline)] text-xs">
          {invoices.map((inv) => (
            <div key={`inv-${inv.id}`} className="px-3.5 py-2.5 space-y-1">
              <div className="flex items-center justify-between">
                <span className="font-mono text-[11px] text-[var(--text-primary)]">
                  {inv.invoice_number}{' '}
                  <span
                    className={`uppercase text-[10px] ${
                      inv.status === 'overdue'
                        ? 'text-rose-400'
                        : inv.status === 'paid'
                          ? 'text-emerald-400'
                          : 'text-amber-300'
                    }`}
                  >
                    ({inv.status})
                  </span>
                </span>
                <span className="font-mono font-semibold text-[var(--text-primary)] tabular-nums">
                  ₹{inv.total_amount.toLocaleString('en-IN')}
                </span>
              </div>
              <div className="space-y-0.5 text-[11px] text-[var(--text-secondary)]">
                {inv.items.map((it, i) => (
                  <div key={i} className="flex justify-between">
                    <span>
                      {it.qty} {it.unit} × {it.sku_name}
                    </span>
                    <span className="font-mono tabular-nums">₹{it.line_total}</span>
                  </div>
                ))}
              </div>
            </div>
          ))}

          {orders
            .filter((o) => o.status !== 'invoiced')
            .map((so) => (
              <div key={`so-${so.id}`} className="px-3.5 py-2.5 space-y-1">
                <div className="flex items-center justify-between">
                  <span className="font-mono text-[11px] text-[var(--text-primary)]">
                    {so.order_number} ({so.status})
                  </span>
                  <span className="font-mono font-semibold text-[var(--text-primary)] tabular-nums">
                    ₹{so.total_amount.toLocaleString('en-IN')}
                  </span>
                </div>
                <div className="space-y-0.5 text-[11px] text-[var(--text-secondary)]">
                  {so.items.map((it, i) => (
                    <div key={i} className="flex justify-between">
                      <span>
                        {it.qty} {it.unit} × {it.sku_name}
                      </span>
                      <span className="font-mono tabular-nums">₹{it.line_total}</span>
                    </div>
                  ))}
                </div>
              </div>
            ))}

          {txs.map((tx) => (
            <div key={`tx-${tx.id}`} className="px-3.5 py-2.5 flex items-center justify-between gap-2">
              <div className="min-w-0">
                <div className="text-[var(--text-primary)] truncate">{tx.summary}</div>
                <div className="font-mono text-[10px] text-zinc-500">{tx.created_at}</div>
              </div>
              <span className="font-mono font-semibold text-[var(--text-primary)] tabular-nums shrink-0">
                ₹{tx.total_amount.toLocaleString('en-IN')}
              </span>
            </div>
          ))}

          {invoices.length === 0 && orders.length === 0 && txs.length === 0 && (
            <div className="px-3.5 py-3 text-zinc-500">No itemized orders or bills found yet.</div>
          )}
        </div>
      </div>
    );
  }

  if (q.kind === 'khata_lookup' && q.customers) {
    return (
      <div className="mt-3 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] overflow-hidden">
        <div className="flex items-center justify-between px-3.5 py-2.5 border-b border-[var(--border-hairline)] text-xs">
          <span className="font-medium text-[var(--text-primary)]">Customer Balances</span>
          <Link href="/crm" className="text-[11px] text-[var(--text-secondary)] hover:text-[var(--text-primary)]">
            Open Customers →
          </Link>
        </div>
        <div className="divide-y divide-[var(--border-hairline)]">
          {q.customers.slice(0, 5).map((c) => (
            <div key={c.id} className="flex items-center justify-between px-3.5 py-2.5 text-xs">
              <div>
                <div className="font-medium text-[var(--text-primary)]">{c.name}</div>
                <div className="text-[11px] text-zinc-500">{c.address}</div>
              </div>
              <div className="font-mono font-semibold text-[var(--text-primary)] tabular-nums">
                ₹{c.khata_balance.toLocaleString('en-IN')}
              </div>
            </div>
          ))}
        </div>
      </div>
    );
  }

  if (q.kind === 'sku_lookup' && q.skus) {
    return (
      <div className="mt-3 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] overflow-hidden">
        <div className="flex items-center justify-between px-3.5 py-2.5 border-b border-[var(--border-hairline)] text-xs">
          <span className="font-medium text-[var(--text-primary)]">Live Stock &amp; Batches</span>
          <Link href="/inventory" className="text-[11px] text-[var(--text-secondary)] hover:text-[var(--text-primary)]">
            Open Inventory →
          </Link>
        </div>
        <div className="divide-y divide-[var(--border-hairline)]">
          {q.skus.map((s) => (
            <div key={s.id} className="px-3.5 py-2.5 text-xs space-y-1.5">
              <div className="flex items-center justify-between">
                <span className="font-medium text-[var(--text-primary)]">{s.name}</span>
                <span className="font-mono text-[var(--text-primary)] tabular-nums">
                  {s.total_stock} {s.base_unit} · ₹{s.selling_price}
                </span>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {s.batches.map((b) => (
                  <span
                    key={b.id}
                    className={`rounded px-1.5 py-0.5 font-mono text-[10px] ${
                      (b.days_to_expiry ?? 99) <= 1
                        ? 'bg-amber-500/15 text-amber-300'
                        : 'bg-white/[0.05] text-[var(--text-secondary)]'
                    }`}
                  >
                    {b.batch_code}: {b.qty_remaining} (exp {b.expiry_date})
                  </span>
                ))}
              </div>
            </div>
          ))}
        </div>
      </div>
    );
  }

  return null;
}

export function TorusChatWorkspace() {
  const {
    dashboard,
    aiStatus,
    busy,
    messages,
    clearMessages,
    sendChatCommand,
    sendAudioCommand,
    handleUndo,
    setDrawerOpen,
    setActiveSpotlight,
    updateAiStatus,
    showToast,
    openScanner,
  } = useShop();

  type ModelOptionValue =
    | 'auto'
    | 'gemini:gemini-3.8-flash'
    | 'or:nvidia/nemotron-3.5-lightning:free'
    | 'groq:llama-3.3-70b-versatile';

  const [input, setInput] = useState('');
  const [selectedModel, setSelectedModel] = useState<ModelOptionValue>('auto');
  const [listening, setListening] = useState(false);
  const [userName] = useLocalUserName();
  const greeting = useTimeGreeting(userName);

  useEffect(() => {
    const saved = loadStoredKeys();
    if (saved.preferredProvider === 'openrouter') {
      setSelectedModel('or:nvidia/nemotron-3.5-lightning:free');
    } else if (saved.preferredProvider === 'gemini') {
      setSelectedModel('gemini:gemini-3.8-flash');
    } else if (saved.preferredProvider === 'groq') {
      setSelectedModel('groq:llama-3.3-70b-versatile');
    }
  }, []);

  const handleModelChange = async (next: ModelOptionValue) => {
    setSelectedModel(next);
    try {
      const saved = loadStoredKeys();
      let patch: Partial<typeof saved> = { preferredProvider: 'auto' };
      if (next.startsWith('or:')) {
        patch = { preferredProvider: 'openrouter', openrouterModel: next.slice(3) };
      } else if (next.startsWith('gemini:')) {
        patch = { preferredProvider: 'gemini', geminiModel: next.slice(7) };
      } else if (next.startsWith('groq:')) {
        patch = { preferredProvider: 'groq', groqModel: next.slice(5) };
      }
      const res = await syncAiSettings({ ...saved, ...patch });
      updateAiStatus(res.ai);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not update model');
    }
  };
  const [voicePrefs] = useVoicePrefs();
  const [micNote, setMicNote] = useState<string | null>(null);
  const [transcribing, setTranscribing] = useState(false);
  const [elapsedSec, setElapsedSec] = useState(0);
  const [speechPulse, setSpeechPulse] = useState(0);
  const [analyser, setAnalyser] = useState<AnalyserNode | null>(null);
  const endRef = useRef<HTMLDivElement | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const recognitionRef = useRef<{ stop: () => void; abort?: () => void } | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const cancelledRef = useRef(false);
  const startingRef = useRef(false);
  const pendingStopRef = useRef(false);

  const stopAudioMeter = useCallback(() => {
    setAnalyser(null);
    if (audioCtxRef.current) {
      void audioCtxRef.current.close().catch(() => {});
      audioCtxRef.current = null;
    }
  }, []);

  useEffect(() => {
    return () => {
      stopAudioMeter();
    };
  }, [stopAudioMeter]);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length, busy]);

  const pulse = useMemo(() => {
    const skus = dashboard?.skus ?? [];
    return {
      expiring: skus.filter((s) => s.has_expiring_tomorrow).length,
      low: skus.filter((s) => s.is_low_stock).length,
      khataDue: dashboard?.totalKhataOutstanding ?? 0,
    };
  }, [dashboard]);

  const stopListening = useCallback(
    (cancel = false) => {
      cancelledRef.current = cancel;
      if (startingRef.current) {
        pendingStopRef.current = true;
      }
      setListening(false);
      stopAudioMeter();
      if (recognitionRef.current) {
        try {
          if (cancel && recognitionRef.current.abort) recognitionRef.current.abort();
          else recognitionRef.current.stop();
        } catch {
          // ignore
        }
        recognitionRef.current = null;
      }
      if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
        mediaRecorderRef.current.stop();
        mediaRecorderRef.current = null;
      }
      if (cancel) {
        setInput('');
      }
    },
    [stopAudioMeter]
  );

  // Live 1s timer + enforce max duration (default 5 min = 300s)
  useEffect(() => {
    if (!listening) {
      setElapsedSec(0);
      return;
    }
    const id = window.setInterval(() => {
      setElapsedSec((prev) => {
        const next = prev + 1;
        if (next >= voicePrefs.maxDurationSeconds) {
          showToast(
            `Reached ${Math.round(voicePrefs.maxDurationSeconds / 60)}-minute mic limit — sending voice command.`
          );
          stopListening(false);
          return prev;
        }
        return next;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [listening, voicePrefs.maxDurationSeconds, showToast, stopListening]);

  const startVoice = useCallback(async () => {
    if (listening || startingRef.current || busy || transcribing) return;
    cancelledRef.current = false;
    pendingStopRef.current = false;
    startingRef.current = true;
    setMicNote(null);

    if (aiStatus.hasSarvamKey && typeof navigator !== 'undefined' && navigator.mediaDevices) {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        if (pendingStopRef.current || cancelledRef.current) {
          stream.getTracks().forEach((t) => t.stop());
          startingRef.current = false;
          pendingStopRef.current = false;
          setListening(false);
          return;
        }
        try {
          const AudioCtx =
            window.AudioContext ||
            (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
          if (AudioCtx) {
            const ctx = new AudioCtx();
            const source = ctx.createMediaStreamSource(stream);
            const node = ctx.createAnalyser();
            node.fftSize = 128;
            node.smoothingTimeConstant = 0.78;
            source.connect(node);
            audioCtxRef.current = ctx;
            setAnalyser(node);
          }
        } catch {
          // Canvas smoothly animates even without Web Audio API
        }

        const chunks: BlobPart[] = [];
        const recorder = new MediaRecorder(stream);
        mediaRecorderRef.current = recorder;

        recorder.ondataavailable = (ev) => {
          if (ev.data.size > 0) chunks.push(ev.data);
        };
        recorder.onstop = () => {
          stopAudioMeter();
          stream.getTracks().forEach((t) => t.stop());
          if (cancelledRef.current) return;
          const blob = new Blob(chunks, { type: recorder.mimeType || 'audio/webm' });
          if (blob.size < 500) {
            setMicNote('Recording was too short — hold or tap mic, speak clearly, then send.');
            return;
          }
          setTranscribing(true);
          const reader = new FileReader();
          reader.onloadend = async () => {
            const base64 = String(reader.result || '').split(',')[1] || '';
            try {
              if (base64) {
                await sendAudioCommand(base64, blob.type || 'audio/webm');
              }
            } finally {
              setTranscribing(false);
            }
          };
          reader.readAsDataURL(blob);
        };

        recorder.start(250);
        startingRef.current = false;
        setListening(true);
        return;
      } catch {
        startingRef.current = false;
        setMicNote('Microphone access denied — type below or tap a suggestion.');
        return;
      }
    }

    const SpeechRec =
      (window as unknown as { SpeechRecognition?: new () => unknown }).SpeechRecognition ||
      (window as unknown as { webkitSpeechRecognition?: new () => unknown }).webkitSpeechRecognition;

    if (!SpeechRec) {
      startingRef.current = false;
      setMicNote('Browser voice capture unavailable — type below or tap a pill.');
      return;
    }

    try {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const rec = new (SpeechRec as any)();
      rec.lang = voicePrefs.speechLang || 'hi-IN';
      rec.continuous = true;
      rec.interimResults = true;
      rec.maxAlternatives = 1;
      recognitionRef.current = rec;

      let finalText = '';
      let latestCombined = '';
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      rec.onresult = (event: any) => {
        let interim = '';
        for (let i = event.resultIndex; i < event.results.length; i++) {
          const t = event.results[i][0].transcript;
          if (event.results[i].isFinal) finalText += ` ${t}`;
          else interim += t;
        }
        latestCombined = `${finalText} ${interim}`.trim();
        setInput(latestCombined);
        setSpeechPulse((p) => p + 1);
      };
      rec.onerror = () => {
        startingRef.current = false;
        setListening(false);
        setMicNote('Could not hear clearly — try again or type below.');
      };
      rec.onend = () => {
        startingRef.current = false;
        setListening(false);
        recognitionRef.current = null;
        const spoken = (finalText.trim() || latestCombined.trim());
        if (!cancelledRef.current && spoken) {
          setInput('');
          void sendChatCommand(spoken);
        }
      };

      startingRef.current = false;
      setListening(true);
      rec.start();
    } catch {
      startingRef.current = false;
      setListening(false);
      setMicNote('Voice capture unavailable — type below or tap a pill.');
    }
  }, [
    listening,
    busy,
    transcribing,
    aiStatus.hasSarvamKey,
    stopAudioMeter,
    sendAudioCommand,
    sendChatCommand,
  ]);

  const toggleVoice = useCallback(() => {
    if (listening) stopListening(false);
    else void startVoice();
  }, [listening, stopListening, startVoice]);

  // Global keyboard shortcut active while on /assistant
  useGlobalVoiceShortcut({
    enabled: true,
    isListening: listening,
    busy: busy || transcribing,
    onStart: () => void startVoice(),
    onStop: () => stopListening(false),
  });

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!input.trim() || busy) return;
    const text = input.trim();
    setInput('');
    await sendChatCommand(text);
  };

  const maxClock = formatDurationClock(voicePrefs.maxDurationSeconds);
  const shortcutHint =
    voicePrefs.triggerMode === 'push_to_talk'
      ? `Hold ${voicePrefs.shortcut.label}`
      : voicePrefs.triggerMode === 'double_tap'
        ? `2× ${voicePrefs.shortcut.label}`
        : voicePrefs.shortcut.label;

  const composerBox = (
    <div className="w-full space-y-1.5">
      {micNote && !listening && !transcribing && (
        <div className="flex items-center gap-2 px-2 text-xs text-amber-600 dark:text-amber-400">
          <span className="h-1.5 w-1.5 rounded-full bg-amber-500" />
          {micNote}
        </div>
      )}

      {listening ? (
        /* Native In-Place Morphing Voice Composer (Zero Layout Shift, 60fps Canvas) */
        <div className="torus-card flex items-center gap-3 rounded-2xl border-emerald-500/45 bg-[var(--bg-surface)] px-3.5 py-2.5 shadow-lg transition-all">
          <span className="relative flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-emerald-500/15 text-emerald-600 dark:text-emerald-400">
            <span className="animate-pulse-subtle absolute inset-0 rounded-xl border border-emerald-500/60" />
            <Mic className="h-4 w-4" />
          </span>

          <div className="flex-1 min-w-0 flex flex-col justify-center">
            <div className="flex items-center gap-3">
              <div className="w-32 sm:w-44 shrink-0">
                <FluidVoiceCanvas
                  mode="listening"
                  analyser={analyser}
                  speechPulse={speechPulse}
                  barCount={24}
                  height={26}
                />
              </div>
              <span className="text-[13px] text-[var(--text-primary)] truncate">
                {input || 'Listening... speak naturally'}
              </span>
            </div>
          </div>

          <span className="hidden sm:inline-block font-mono text-[11px] text-[var(--text-muted)] tabular-nums shrink-0">
            {formatDurationClock(elapsedSec)} / {maxClock}
          </span>

          <button
            type="button"
            onClick={() => stopListening(true)}
            title="Cancel recording"
            aria-label="Cancel recording"
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-[var(--text-muted)] hover:bg-[var(--bg-hover)] hover:text-rose-500 transition-colors cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>

          <button
            type="button"
            onClick={() => stopListening(false)}
            title="Finish & send"
            aria-label="Finish and send voice"
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-emerald-500 text-white hover:bg-emerald-600 transition-colors cursor-pointer"
          >
            <ArrowUp className="h-4 w-4" />
          </button>
        </div>
      ) : transcribing ? (
        <div className="torus-card flex items-center gap-3 rounded-2xl px-4 py-2.5 shadow-lg transition-all">
          <div className="w-24 shrink-0">
            <FluidVoiceCanvas mode="transcribing" barCount={16} height={26} />
          </div>
          <span className="text-[13px] font-medium text-[var(--text-secondary)]">
            Transcribing your voice...
          </span>
        </div>
      ) : (
        <form
          onSubmit={handleSubmit}
          className="torus-card flex items-center gap-2 rounded-2xl p-2 pl-3 focus-within:border-[var(--border-strong)] transition-colors"
        >
          <button
            type="button"
            onClick={() => openScanner('assistant')}
            title="Camera & Document OCR (Send to Assistant or Inventory)"
            aria-label="Scan document or bill with camera"
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-[var(--text-muted)] hover:bg-[var(--bg-hover)] hover:text-emerald-500 transition-colors cursor-pointer"
          >
            <FileScan className="h-4 w-4" strokeWidth={1.75} />
          </button>

          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Message Torus or tap mic to speak..."
            className="flex-1 bg-transparent py-2 text-[14px] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none min-w-0"
          />

          <button
            type="button"
            onClick={() => toggleVoice()}
            disabled={busy}
            title={`Speak (${shortcutHint})`}
            aria-label="Speak command"
            className="relative flex h-10 sm:h-9 items-center gap-1.5 rounded-xl px-3 sm:px-2.5 text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] transition-all cursor-pointer disabled:opacity-40"
          >
            <Mic className="h-4.5 w-4.5 sm:h-4 sm:w-4" />
            <kbd className="hidden md:inline rounded border border-[var(--border-hairline)] bg-[var(--bg-elevated)] px-1.5 py-0.5 font-mono text-[10px] text-[var(--text-muted)]">
              {voicePrefs.shortcut.label}
            </kbd>
          </button>

          <button
            type="submit"
            disabled={busy || !input.trim()}
            aria-label="Send message"
            className="torus-btn-primary flex h-9 w-9 shrink-0 items-center justify-center rounded-xl transition-opacity disabled:opacity-30 cursor-pointer"
          >
            {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <ArrowUp className="h-4 w-4" />}
          </button>
        </form>
      )}
    </div>
  );

  const hasConversation = messages.length > 0;

  return (
    <div className="flex flex-col h-[calc(100vh-3.25rem)] lg:h-screen -my-6 sm:-my-8">
      {/* Subtle Top Store Pulse Header */}
      <div className="shrink-0 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 py-3 border-b border-[var(--border-hairline)]">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-[var(--text-secondary)]">
          <Link
            href="/inventory"
            className="inline-flex items-center gap-1.5 hover:text-[var(--text-primary)] transition-colors"
          >
            <span className="h-1.5 w-1.5 rounded-full bg-amber-400" />
            <span className="font-mono tabular-nums text-[var(--text-primary)]">{pulse.expiring}</span>
            <span>expiring tomorrow</span>
          </Link>
          <Link
            href="/restock"
            className="inline-flex items-center gap-1.5 hover:text-[var(--text-primary)] transition-colors"
          >
            <span className="h-1.5 w-1.5 rounded-full bg-rose-400" />
            <span className="font-mono tabular-nums text-[var(--text-primary)]">{pulse.low}</span>
            <span>low stock</span>
          </Link>
          <Link
            href="/crm"
            className="inline-flex items-center gap-1.5 hover:text-[var(--text-primary)] transition-colors"
          >
            <span className="font-mono tabular-nums text-[var(--text-primary)]">
              ₹{pulse.khataDue.toLocaleString('en-IN')}
            </span>
            <span>receivables</span>
          </Link>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <label className="inline-flex items-center gap-1 rounded-md border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2 py-1 text-[11px] text-[var(--text-secondary)] hover:border-[var(--border-strong)] transition-colors">
            <SlidersHorizontal className="h-3 w-3 text-zinc-500" />
            <select
              aria-label="Select AI Model"
              value={selectedModel}
              onChange={(e) => void handleModelChange(e.target.value as ModelOptionValue)}
              className="bg-transparent text-[11px] text-[var(--text-secondary)] focus:outline-none cursor-pointer max-w-[52vw] sm:max-w-none truncate"
            >
              <option value="auto" className="bg-[var(--bg-surface)] text-[var(--text-primary)]">
                Auto (Smart Failover)
              </option>
              <option value="gemini:gemini-3.8-flash" className="bg-[var(--bg-surface)] text-[var(--text-primary)]">
                Gemini 3.8 Flash
              </option>
              <option
                value="or:nvidia/nemotron-3.5-lightning:free"
                className="bg-[var(--bg-surface)] text-[var(--text-primary)]"
              >
                Nemotron 3.5 (OpenRouter)
              </option>
              <option value="groq:llama-3.3-70b-versatile" className="bg-[var(--bg-surface)] text-[var(--text-primary)]">
                Llama 3.3 70B (Groq)
              </option>
            </select>
          </label>
          {hasConversation && (
            <button
              type="button"
              onClick={clearMessages}
              className="inline-flex items-center gap-1 rounded-md border border-[var(--border-hairline)] px-2 py-1 text-[11px] text-[var(--text-secondary)] hover:bg-white/[0.04] hover:text-[var(--text-primary)] cursor-pointer"
              title="New conversation"
            >
              <Trash2 className="h-3 w-3" />
              Clear
            </button>
          )}
        </div>
      </div>

      {/* Main Scrollable Chat Stream or Centered Welcome Hero */}
      {!hasConversation ? (
        <div className="flex-1 flex flex-col items-center justify-center px-2 pb-12">
          <div className="w-full max-w-[680px] space-y-6">
            {/* Minimalist Welcome */}
            <div className="text-center space-y-2">
              <div className="inline-flex h-11 w-11 items-center justify-center rounded-2xl bg-[var(--accent-solid)] shadow-xs mb-1">
                <svg viewBox="0 0 32 32" className="h-5 w-5" fill="none">
                  <circle cx="16" cy="16" r="10" stroke="var(--accent-contrast)" strokeWidth="3.2" />
                  <circle cx="16" cy="16" r="3" fill="#10B981" />
                </svg>
              </div>
              <h1 className="text-2xl sm:text-[28px] font-semibold tracking-[-0.025em] text-[var(--text-primary)]">
                {greeting}. How can I help?
              </h1>
              <p className="text-xs sm:text-[13px] text-zinc-500">
                Speak or type naturally to log sales, check stock, update customer balances, get
                your daily briefing, or draft supplier restock orders.
              </p>
            </div>

            {composerBox}

            {/* Suggestion Pills */}
            <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
              {SUGGESTION_PILLS.map((pill) => (
                <button
                  key={pill.label}
                  type="button"
                  disabled={busy}
                  onClick={() => void sendChatCommand(pill.prompt)}
                  className="rounded-full border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3.5 py-1.5 text-xs text-[var(--text-secondary)] hover:border-[var(--border-strong)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] transition-colors cursor-pointer disabled:opacity-40"
                >
                  {pill.label}
                </button>
              ))}
            </div>
          </div>
        </div>
      ) : (
        <>
          <div className="flex-1 overflow-y-auto py-6">
            <div className="mx-auto max-w-[740px] space-y-6">
              {messages.map((msg: ChatMessage) => (
                <div
                  key={msg.id}
                  className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}
                >
                  {msg.role === 'user' ? (
                    <div className="max-w-[82%] rounded-2xl rounded-br-sm bg-[var(--accent-solid)] px-4 py-2.5 text-[13.5px] text-[var(--accent-contrast)] shadow-xs">
                      {msg.text}
                    </div>
                  ) : (
                    <div className="w-full space-y-1">
                      <div className="flex items-center gap-2 text-[11px] text-zinc-500">
                        <span className="font-semibold text-[var(--text-secondary)]">Torus</span>
                        <span>·</span>
                        <span className="font-mono">{msg.timestamp}</span>
                        {msg.response && (
                          <ModelTelemetryInfoBadge
                            telemetry={msg.response.modelTelemetry}
                            providerFallback={msg.response.providerUsed}
                          />
                        )}
                        {msg.response?.traces && msg.response.traces.length > 0 && (
                          <button
                            type="button"
                            onClick={() => setDrawerOpen(true)}
                            className="ml-auto inline-flex items-center gap-1 font-mono text-[10px] text-zinc-500 hover:text-[var(--text-primary)] cursor-pointer"
                          >
                            <Terminal className="h-3 w-3" />
                            {msg.response.traces.length} MCP ·{' '}
                            {msg.response.traces.reduce((s, t) => s + t.latencyMs, 0)}ms
                          </button>
                        )}
                      </div>

                      <p
                        className={`text-[14px] leading-relaxed ${
                          msg.isError ? 'text-rose-400' : 'text-[var(--text-primary)]'
                        }`}
                      >
                        {msg.text}
                      </p>

                      {msg.response?.createdCustomer && (
                        <div className="mt-3 torus-card rounded-xl p-3.5 flex flex-wrap items-center justify-between gap-3">
                          <div className="min-w-0">
                            <div className="text-xs font-semibold text-[var(--text-primary)]">
                              {msg.response.createdCustomer.name}
                            </div>
                            <div className="mt-0.5 text-[11px] text-[var(--text-muted)]">
                              {msg.response.createdCustomer.phone || 'Phone not set'} ·{' '}
                              {msg.response.createdCustomer.address || 'Address not set'} · Limit ₹
                              {msg.response.createdCustomer.credit_limit.toLocaleString('en-IN')}
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() => msg.response && setActiveSpotlight(msg.response)}
                            className="torus-btn-primary rounded-lg px-3 py-1.5 text-[11px] font-semibold cursor-pointer"
                          >
                            Edit Customer Details
                          </button>
                        </div>
                      )}

                      {msg.response?.confirmationCard && !msg.response?.createdCustomer && (
                        <InlineConfirmationCard
                          res={msg.response}
                          busy={busy}
                          onUndo={handleUndo}
                        />
                      )}

                      {msg.response?.briefing && (
                        <InlineBriefingCard
                          briefing={msg.response.briefing}
                          onTriggerRestock={() =>
                            void sendChatCommand('WhatsApp restock order bana do')
                          }
                        />
                      )}

                      {msg.response?.restockGroups && msg.response.restockGroups.length > 0 && (
                        <InlineRestockCards groups={msg.response.restockGroups} />
                      )}

                      {msg.response?.queryData && <InlineQueryCard res={msg.response} />}
                    </div>
                  )}
                </div>
              ))}

              {busy && !transcribing && (
                <div className="flex items-center gap-2.5 text-xs text-[var(--text-muted)]">
                  <div className="w-16">
                    <FluidVoiceCanvas mode="processing" barCount={10} height={18} />
                  </div>
                  <span>Running MCP tools...</span>
                </div>
              )}
              <div ref={endRef} />
            </div>
          </div>

          {/* Bottom-Docked Composer + Quick Action Pills */}
          <div className="shrink-0 border-t border-[var(--border-hairline)] bg-[var(--bg-canvas)] pt-3 pb-4">
            <div className="mx-auto max-w-[740px] space-y-2.5">
              <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
                {SUGGESTION_PILLS.slice(0, 5).map((pill) => (
                  <button
                    key={pill.label}
                    type="button"
                    disabled={busy}
                    onClick={() => void sendChatCommand(pill.prompt)}
                    className="shrink-0 rounded-full border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3 py-1 text-[11px] text-[var(--text-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--text-primary)] transition-colors cursor-pointer disabled:opacity-40"
                  >
                    {pill.label}
                  </button>
                ))}
              </div>
              {composerBox}
            </div>
          </div>
        </>
      )}
    </div>
  );
}
