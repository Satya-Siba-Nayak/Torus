'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { Activity, Cctv, Eye, Loader2, Radio, ScanLine, ShieldAlert } from 'lucide-react';
import type { CctvSnapshot } from '@torus/shared';
import { useShop } from '@/components/ShopProvider';
import { fetchCctv, scanCctvFrame, updateCctvAlert } from '@/lib/api';

const KIND_STYLE: Record<string, string> = {
  shelf: 'border-sky-400/70 bg-sky-400/15',
  counter: 'border-emerald-400/70 bg-emerald-400/15',
  door: 'border-amber-400/80 bg-amber-400/15',
};

export default function CctvAddonPage() {
  const { showToast } = useShop();
  const [snap, setSnap] = useState<CctvSnapshot | null>(null);
  const [cameraId, setCameraId] = useState(1);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [autoWatch, setAutoWatch] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      setSnap(await fetchCctv());
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to load CCTV addon');
    } finally {
      setLoading(false);
    }
  }, [showToast]);

  useEffect(() => {
    void load();
  }, [load]);

  const scan = useCallback(async () => {
    setBusy(true);
    try {
      const res = await scanCctvFrame();
      setSnap(res.snapshot);
      showToast(res.summary);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Scan failed');
    } finally {
      setBusy(false);
    }
  }, [showToast]);

  useEffect(() => {
    if (!autoWatch) return;
    const id = window.setInterval(() => {
      void scan();
    }, 10000);
    return () => window.clearInterval(id);
  }, [autoWatch, scan]);

  const resolveAlert = async (id: number, status: 'dismissed' | 'cleared') => {
    setBusy(true);
    try {
      const res = await updateCctvAlert(id, status);
      setSnap(res.snapshot);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not update alert');
    } finally {
      setBusy(false);
    }
  };

  const zones = (snap?.zones ?? []).filter((zone) => zone.camera_id === cameraId);
  const maxDwell = Math.max(1, ...(snap?.interest.map((item) => item.dwell_seconds) ?? [1]));
  const totalDwell = (snap?.interest ?? []).reduce((s, i) => s + i.dwell_seconds, 0);
  const topInterest = snap?.interest?.[0];

  return (
    <div className="space-y-6 pb-16">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <Link
            href="/addons"
            className="text-[11px] font-medium uppercase tracking-[0.08em] text-[var(--text-muted)] hover:text-[var(--text-primary)]"
          >
            ← Marketplace
          </Link>
          <h1 className="mt-1 text-2xl font-bold tracking-[-0.025em] text-[var(--text-primary)]">
            CCTV Floor Intelligence
          </h1>
          <p className="mt-1 max-w-2xl text-xs text-[var(--text-secondary)]">
            Live shelf attention heatmaps, dwell tracking, and unpaid walk-out cross-checks against
            your billing ledger.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setAutoWatch((v) => !v)}
            className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-medium cursor-pointer ${
              autoWatch
                ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                : 'torus-card text-[var(--text-secondary)]'
            }`}
          >
            <Radio className={`h-3.5 w-3.5 ${autoWatch ? 'animate-pulse' : ''}`} />
            {autoWatch ? 'Auto-Watch: ON' : 'Auto-Watch (10s)'}
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() => void scan()}
            className="torus-btn-primary inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold disabled:opacity-50 cursor-pointer"
          >
            {busy ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <ScanLine className="h-3.5 w-3.5" />
            )}
            Scan Frame
          </button>
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="torus-card rounded-2xl p-4">
          <div className="flex items-center justify-between text-[11px] text-[var(--text-muted)]">
            <span>Active Cameras</span>
            <Cctv className="h-3.5 w-3.5" />
          </div>
          <div className="mt-1.5 font-mono text-2xl font-bold text-[var(--text-primary)] tabular-nums">
            {snap?.cameras.length ?? 0}
          </div>
        </div>
        <div className="torus-card rounded-2xl p-4">
          <div className="flex items-center justify-between text-[11px] text-[var(--text-muted)]">
            <span>Open Walk-out Alerts</span>
            <ShieldAlert className="h-3.5 w-3.5 text-amber-500" />
          </div>
          <div className="mt-1.5 font-mono text-2xl font-bold text-amber-600 dark:text-amber-400 tabular-nums">
            {snap?.openAlertCount ?? 0}
          </div>
        </div>
        <div className="torus-card rounded-2xl p-4">
          <div className="flex items-center justify-between text-[11px] text-[var(--text-muted)]">
            <span>Top Attention SKU</span>
            <Eye className="h-3.5 w-3.5 text-sky-500" />
          </div>
          <div className="mt-1.5 text-sm font-bold text-[var(--text-primary)] truncate">
            {topInterest ? topInterest.sku_name : '—'}
          </div>
          <div className="text-[11px] font-mono text-[var(--text-muted)]">
            {topInterest ? `${topInterest.dwell_seconds}s dwell` : 'Waiting for scan'}
          </div>
        </div>
        <div className="torus-card rounded-2xl p-4">
          <div className="flex items-center justify-between text-[11px] text-[var(--text-muted)]">
            <span>Total Shelf Dwell</span>
            <Activity className="h-3.5 w-3.5 text-emerald-500" />
          </div>
          <div className="mt-1.5 font-mono text-2xl font-bold text-[var(--text-primary)] tabular-nums">
            {totalDwell}s
          </div>
        </div>
      </div>

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1.4fr)_minmax(280px,0.8fr)]">
        <section className="torus-card rounded-2xl p-4">
          <div className="mb-3 flex flex-wrap items-center gap-2">
            <Cctv className="h-4 w-4 text-[var(--text-muted)]" />
            <span className="text-sm font-semibold text-[var(--text-primary)]">Floor Feed</span>
            <span className="rounded-full border border-[var(--border-hairline)] px-2 py-0.5 text-[10px] uppercase tracking-wide text-[var(--text-muted)]">
              {snap?.mode === 'demo' ? 'Demo' : 'Live'}
            </span>
            {(snap?.cameras ?? []).map((camera) => (
              <button
                key={camera.id}
                type="button"
                onClick={() => setCameraId(camera.id)}
                className={`rounded-full px-2.5 py-1 text-[11px] font-medium cursor-pointer ${
                  camera.id === cameraId
                    ? 'torus-btn-primary'
                    : 'border border-[var(--border-hairline)] text-[var(--text-secondary)]'
                }`}
              >
                {camera.name}
              </button>
            ))}
          </div>

          <div className="relative h-[400px] overflow-hidden rounded-xl border border-white/10 bg-[#0c0c10] text-zinc-100">
            <div className="absolute inset-0 bg-[linear-gradient(rgba(255,255,255,0.04)_1px,transparent_1px),linear-gradient(90deg,rgba(255,255,255,0.04)_1px,transparent_1px)] bg-[size:32px_32px]" />
            {busy && (
              <div className="pointer-events-none absolute inset-x-0 top-0 h-1 bg-emerald-400 shadow-[0_0_16px_#10b981] animate-pulse" />
            )}
            {loading && (
              <div className="absolute inset-0 grid place-items-center text-xs text-zinc-400">
                Loading feed…
              </div>
            )}
            {zones.map((zone) => (
              <div
                key={zone.id}
                className={`absolute rounded-md border px-2 py-1 ${KIND_STYLE[zone.kind] ?? 'border-zinc-500 bg-zinc-500/10'}`}
                style={{
                  left: `${zone.x}%`,
                  top: `${zone.y}%`,
                  width: `${zone.w}%`,
                  height: `${zone.h}%`,
                }}
              >
                <div className="text-[11px] font-semibold text-white">{zone.name}</div>
                <div className="text-[10px] uppercase tracking-wide text-zinc-300">{zone.kind}</div>
              </div>
            ))}
            <div className="absolute bottom-3 left-3 rounded-md bg-black/65 px-2 py-0.5 font-mono text-[10px] text-zinc-300">
              {(snap?.cameras ?? []).find((camera) => camera.id === cameraId)?.stream_label}
            </div>
          </div>
          <p className="mt-3 text-[11px] leading-relaxed text-[var(--text-muted)]">{snap?.note}</p>
        </section>

        <div className="space-y-4">
          <section className="torus-card rounded-2xl p-4">
            <div className="mb-3 flex items-center justify-between">
              <h2 className="text-sm font-semibold text-[var(--text-primary)]">
                What people linger on
              </h2>
              <span className="text-[10px] uppercase tracking-wide text-[var(--text-muted)]">
                Dwell
              </span>
            </div>
            <div className="space-y-3">
              {(snap?.interest ?? []).map((item) => (
                <div key={item.sku_id}>
                  <div className="mb-1 flex items-baseline justify-between gap-3 text-xs">
                    <span className="font-medium text-[var(--text-primary)]">{item.sku_name}</span>
                    <span className="font-mono tabular-nums text-[var(--text-muted)]">
                      {item.dwell_seconds}s
                    </span>
                  </div>
                  <div className="h-1.5 overflow-hidden rounded-full bg-[var(--chart-bar-muted)]">
                    <div
                      className="h-full rounded-full bg-sky-500"
                      style={{ width: `${Math.max(8, (item.dwell_seconds / maxDwell) * 100)}%` }}
                    />
                  </div>
                </div>
              ))}
              {!loading && (snap?.interest.length ?? 0) === 0 && (
                <p className="text-xs text-[var(--text-muted)]">No shelf attention yet.</p>
              )}
            </div>
          </section>

          <section className="torus-card rounded-2xl p-4">
            <div className="mb-3 flex items-center gap-2">
              <ShieldAlert className="h-4 w-4 text-amber-500" />
              <h2 className="text-sm font-semibold text-[var(--text-primary)]">Unpaid walk-outs</h2>
              <span className="ml-auto font-mono text-[11px] font-semibold tabular-nums text-amber-600 dark:text-amber-300">
                {snap?.openAlertCount ?? 0} open
              </span>
            </div>
            <div className="space-y-2.5">
              {(snap?.alerts ?? []).map((alert) => (
                <article
                  key={alert.id}
                  className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-elevated)] p-3"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="text-xs font-semibold text-[var(--text-primary)]">
                        {alert.track_label} · {alert.sku_name}
                      </div>
                      <p className="mt-1 text-[11px] leading-relaxed text-[var(--text-muted)]">
                        {alert.reason}
                      </p>
                    </div>
                    <span
                      className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide ${
                        alert.status === 'open'
                          ? 'bg-amber-500/15 text-amber-700 dark:text-amber-300'
                          : 'bg-black/[0.05] dark:bg-white/[0.06] text-[var(--text-muted)]'
                      }`}
                    >
                      {alert.status}
                    </span>
                  </div>
                  {alert.status === 'open' && (
                    <div className="mt-2.5 flex gap-2">
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void resolveAlert(alert.id, 'cleared')}
                        className="rounded-lg bg-emerald-500/15 px-2.5 py-1 text-[11px] font-semibold text-emerald-700 dark:text-emerald-300 cursor-pointer disabled:opacity-50"
                      >
                        Match bill
                      </button>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void resolveAlert(alert.id, 'dismissed')}
                        className="rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2.5 py-1 text-[11px] text-[var(--text-secondary)] cursor-pointer disabled:opacity-50"
                      >
                        Dismiss
                      </button>
                    </div>
                  )}
                </article>
              ))}
            </div>
          </section>
        </div>
      </div>

      <section className="torus-card rounded-2xl p-4">
        <h2 className="mb-3 text-sm font-semibold text-[var(--text-primary)]">
          Recent vision events
        </h2>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="text-[10px] uppercase tracking-wide text-[var(--text-muted)]">
              <tr>
                <th className="pb-2 font-medium">When</th>
                <th className="pb-2 font-medium">Track</th>
                <th className="pb-2 font-medium">Event</th>
                <th className="pb-2 font-medium">Product</th>
                <th className="pb-2 font-medium">Dwell</th>
              </tr>
            </thead>
            <tbody>
              {(snap?.events ?? []).map((event) => (
                <tr
                  key={event.id}
                  className="border-t border-[var(--border-hairline)] text-[var(--text-secondary)]"
                >
                  <td className="py-2 pr-3 font-mono text-[10px] text-[var(--text-muted)]">
                    {event.created_at}
                  </td>
                  <td className="py-2 pr-3 font-medium text-[var(--text-primary)]">
                    {event.track_label}
                  </td>
                  <td className="py-2 pr-3 capitalize">{event.event_type}</td>
                  <td className="py-2 pr-3">{event.sku_name ?? '—'}</td>
                  <td className="py-2 font-mono tabular-nums">
                    {event.dwell_seconds ? `${event.dwell_seconds}s` : '—'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
