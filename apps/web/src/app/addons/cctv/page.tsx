'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { Cctv, Loader2, ScanLine, ShieldAlert } from 'lucide-react';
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

  const scan = async () => {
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
  };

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

  return (
    <div className="space-y-6 pb-16">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <Link href="/addons" className="text-[11px] uppercase tracking-[0.08em] text-zinc-500 hover:text-zinc-300">
            Marketplace
          </Link>
          <h1 className="mt-1 text-xl font-semibold tracking-[-0.02em] text-zinc-100">CCTV Floor</h1>
          <p className="mt-1 max-w-2xl text-xs text-zinc-500">
            Shelf attention and unpaid walk-outs. This build replays a demo floor. A live camera
            plugs in later through the same zones and bill check.
          </p>
        </div>
        <button
          type="button"
          disabled={busy}
          onClick={() => void scan()}
          className="inline-flex items-center gap-1.5 rounded-lg bg-zinc-100 px-3 py-1.5 text-xs font-semibold text-zinc-950 hover:bg-white disabled:opacity-50 cursor-pointer"
        >
          {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <ScanLine className="h-3.5 w-3.5" />}
          Scan frame
        </button>
      </div>

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1.4fr)_minmax(280px,0.8fr)]">
        <section className="rounded-2xl border border-white/[0.07] bg-[#121216] p-4">
          <div className="mb-3 flex flex-wrap items-center gap-2">
            <Cctv className="h-4 w-4 text-zinc-400" />
            <span className="text-sm font-medium text-zinc-200">Floor feed</span>
            <span className="rounded-full border border-white/10 px-2 py-0.5 text-[10px] uppercase tracking-wide text-zinc-500">
              {snap?.mode === 'demo' ? 'Demo' : 'Live'}
            </span>
            {(snap?.cameras ?? []).map((camera) => (
              <button
                key={camera.id}
                type="button"
                onClick={() => setCameraId(camera.id)}
                className={`rounded-full px-2.5 py-1 text-[11px] cursor-pointer ${
                  camera.id === cameraId
                    ? 'bg-zinc-100 text-zinc-950'
                    : 'border border-white/10 text-zinc-400'
                }`}
              >
                {camera.name}
              </button>
            ))}
          </div>

          <div className="relative h-[420px] overflow-hidden rounded-xl border border-white/[0.06] bg-[#0c0c10]">
            <div className="absolute inset-0 bg-[linear-gradient(rgba(255,255,255,0.03)_1px,transparent_1px),linear-gradient(90deg,rgba(255,255,255,0.03)_1px,transparent_1px)] bg-[size:32px_32px]" />
            {loading && (
              <div className="absolute inset-0 grid place-items-center text-xs text-zinc-500">Loading feed…</div>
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
                <div className="text-[11px] font-medium text-zinc-100">{zone.name}</div>
                <div className="text-[10px] uppercase tracking-wide text-zinc-400">{zone.kind}</div>
              </div>
            ))}
            <div className="absolute bottom-3 left-3 text-[10px] text-zinc-500">
              {(snap?.cameras ?? []).find((camera) => camera.id === cameraId)?.stream_label}
            </div>
          </div>
          <p className="mt-3 text-[11px] leading-relaxed text-zinc-500">{snap?.note}</p>
        </section>

        <div className="space-y-4">
          <section className="rounded-2xl border border-white/[0.07] bg-[#121216] p-4">
            <div className="mb-3 flex items-center justify-between">
              <h2 className="text-sm font-medium text-zinc-200">What people linger on</h2>
              <span className="text-[10px] uppercase tracking-wide text-zinc-500">Dwell</span>
            </div>
            <div className="space-y-3">
              {(snap?.interest ?? []).map((item) => (
                <div key={item.sku_id}>
                  <div className="mb-1 flex items-baseline justify-between gap-3 text-xs">
                    <span className="text-zinc-200">{item.sku_name}</span>
                    <span className="tabular-nums text-zinc-500">{item.dwell_seconds}s</span>
                  </div>
                  <div className="h-1.5 overflow-hidden rounded-full bg-white/5">
                    <div
                      className="h-full rounded-full bg-sky-400/80"
                      style={{ width: `${Math.max(8, (item.dwell_seconds / maxDwell) * 100)}%` }}
                    />
                  </div>
                </div>
              ))}
              {!loading && (snap?.interest.length ?? 0) === 0 && (
                <p className="text-xs text-zinc-500">No shelf attention yet.</p>
              )}
            </div>
          </section>

          <section className="rounded-2xl border border-white/[0.07] bg-[#121216] p-4">
            <div className="mb-3 flex items-center gap-2">
              <ShieldAlert className="h-4 w-4 text-amber-300" />
              <h2 className="text-sm font-medium text-zinc-200">Unpaid walk-outs</h2>
              <span className="ml-auto text-[11px] tabular-nums text-amber-200">
                {snap?.openAlertCount ?? 0} open
              </span>
            </div>
            <div className="space-y-3">
              {(snap?.alerts ?? []).map((alert) => (
                <article key={alert.id} className="rounded-xl border border-white/[0.06] bg-black/20 p-3">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="text-xs font-medium text-zinc-100">
                        {alert.track_label} · {alert.sku_name}
                      </div>
                      <p className="mt-1 text-[11px] leading-relaxed text-zinc-500">{alert.reason}</p>
                    </div>
                    <span
                      className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] uppercase tracking-wide ${
                        alert.status === 'open'
                          ? 'bg-amber-400/15 text-amber-200'
                          : 'bg-white/5 text-zinc-400'
                      }`}
                    >
                      {alert.status}
                    </span>
                  </div>
                  {alert.status === 'open' && (
                    <div className="mt-2 flex gap-2">
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void resolveAlert(alert.id, 'cleared')}
                        className="rounded-md bg-emerald-500/15 px-2 py-1 text-[11px] text-emerald-200 cursor-pointer disabled:opacity-50"
                      >
                        Match bill
                      </button>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void resolveAlert(alert.id, 'dismissed')}
                        className="rounded-md bg-white/5 px-2 py-1 text-[11px] text-zinc-300 cursor-pointer disabled:opacity-50"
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

      <section className="rounded-2xl border border-white/[0.07] bg-[#121216] p-4">
        <h2 className="mb-3 text-sm font-medium text-zinc-200">Recent vision events</h2>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="text-[10px] uppercase tracking-wide text-zinc-500">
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
                <tr key={event.id} className="border-t border-white/[0.04] text-zinc-300">
                  <td className="py-2 pr-3 font-mono text-[10px] text-zinc-500">{event.created_at}</td>
                  <td className="py-2 pr-3">{event.track_label}</td>
                  <td className="py-2 pr-3 capitalize">{event.event_type}</td>
                  <td className="py-2 pr-3">{event.sku_name ?? '—'}</td>
                  <td className="py-2 tabular-nums">{event.dwell_seconds ? `${event.dwell_seconds}s` : '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
