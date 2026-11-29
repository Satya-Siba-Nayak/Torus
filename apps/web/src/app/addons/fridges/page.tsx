'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import {
  AlertTriangle,
  CheckCircle2,
  DoorOpen,
  Radio,
  RefreshCw,
  Snowflake,
  Thermometer,
} from 'lucide-react';
import { useShop } from '@/components/ShopProvider';
import { fetchFridges, readFridges, registerFridge, setFridgeDoor, type FridgeUnit } from '@/lib/api';
import { useColdChainCopy } from '@/lib/cold-chain-i18n';

export default function FridgeAddonPage() {
  const { dashboard, showToast } = useShop();
  const copy = useColdChainCopy();
  const [fridges, setFridges] = useState<FridgeUnit[]>([]);
  const [busy, setBusy] = useState(false);
  const [autoPoll, setAutoPoll] = useState(false);
  const [unitName, setUnitName] = useState('');
  const [unitKind, setUnitKind] = useState<'freezer' | 'deep_freezer'>('deep_freezer');
  const [pairing, setPairing] = useState(false);

  const load = useCallback(async () => {
    try {
      setFridges((await fetchFridges()).fridges);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to load fridges');
    }
  }, [showToast]);

  useEffect(() => {
    void load();
  }, [load]);

  const read = useCallback(async () => {
    setBusy(true);
    try {
      setFridges((await readFridges()).fridges);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Sensor read failed');
    } finally {
      setBusy(false);
    }
  }, [showToast]);

  useEffect(() => {
    if (!autoPoll) return;
    const id = window.setInterval(() => {
      void read();
    }, 12000);
    return () => window.clearInterval(id);
  }, [autoPoll, read]);

  const toggleDoor = async (unit: FridgeUnit) => {
    setBusy(true);
    try {
      setFridges((await setFridgeDoor(unit.id, !unit.door_open)).fridges);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not update door');
    } finally {
      setBusy(false);
    }
  };

  const pairUnit = async () => {
    if (!unitName.trim()) return;
    setPairing(true);
    try {
      await new Promise((resolve) => window.setTimeout(resolve, 700));
      setFridges((await registerFridge({ name: unitName.trim(), kind: unitKind, location: 'Back store' })).fridges);
      setUnitName('');
      showToast(copy.paired);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not pair unit');
    } finally {
      setPairing(false);
    }
  };

  const kindLabel = (kind: FridgeUnit['kind']) =>
    kind === 'deep_freezer' ? copy.kindDeep : kind === 'freezer' ? copy.kindFreezer : copy.kindChiller;

  const alertCount = fridges.filter((f) => Boolean(f.alert)).length;
  const openDoors = fridges.filter((f) => f.door_open).length;
  const safeCount = fridges.length - alertCount;
  const coldChainSkus = (dashboard?.skus ?? []).filter(
    (s) => s.category === 'Dairy' || s.category === 'Beverages' || s.category === 'Fresh Milk & Paneer'
  );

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
            Cold-Chain Fridge Watch
          </h1>
          <p className="mt-1 text-xs text-[var(--text-secondary)]">
            Live chiller &amp; freezer telemetry, door alerts, and perishable dairy protection.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setAutoPoll((v) => !v)}
            className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-medium cursor-pointer ${
              autoPoll
                ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                : 'torus-card text-[var(--text-secondary)]'
            }`}
          >
            <Radio className={`h-3.5 w-3.5 ${autoPoll ? 'animate-pulse' : ''}`} />
            {autoPoll ? 'Live Poll: ON' : 'Auto-Poll (12s)'}
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() => void read()}
            className="torus-btn-primary inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold disabled:opacity-50 cursor-pointer"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${busy ? 'animate-spin' : ''}`} />
            Read Sensors
          </button>
        </div>
      </div>

      <form
        className="torus-card flex flex-col gap-3 rounded-2xl p-4 sm:p-5"
        onSubmit={(event) => {
          event.preventDefault();
          void pairUnit();
        }}
      >
        <div>
          <h2 className="text-sm font-semibold text-[var(--text-primary)]">{copy.pairTitle}</h2>
          <p className="mt-1 text-[11px] text-[var(--text-muted)]">{copy.pairBody}</p>
        </div>
        <div className="flex flex-col gap-2 sm:flex-row">
          <input
            value={unitName}
            onChange={(event) => setUnitName(event.target.value)}
            placeholder={copy.unitName}
            className="flex-1 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-input)] px-3 py-2 text-xs text-[var(--text-primary)]"
          />
          <select
            value={unitKind}
            onChange={(event) => setUnitKind(event.target.value === 'freezer' ? 'freezer' : 'deep_freezer')}
            className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-input)] px-3 py-2 text-xs text-[var(--text-primary)] sm:w-44"
          >
            <option value="freezer">{copy.freezer}</option>
            <option value="deep_freezer">{copy.deepFreezer}</option>
          </select>
          <button
            type="submit"
            disabled={pairing || !unitName.trim()}
            className="torus-btn-primary rounded-xl px-3.5 py-2 text-xs font-semibold disabled:opacity-50 cursor-pointer"
          >
            {pairing ? copy.pairing : copy.pairWifi}
          </button>
        </div>
      </form>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="torus-card rounded-2xl p-4">
          <div className="flex items-center justify-between text-[11px] text-[var(--text-muted)]">
            <span>Cold Units</span>
            <Snowflake className="h-3.5 w-3.5 text-sky-500" />
          </div>
          <div className="mt-1.5 font-mono text-2xl font-bold text-[var(--text-primary)] tabular-nums">
            {fridges.length}
          </div>
        </div>
        <div className="torus-card rounded-2xl p-4">
          <div className="flex items-center justify-between text-[11px] text-[var(--text-muted)]">
            <span>Safe Range</span>
            <CheckCircle2 className="h-3.5 w-3.5 text-emerald-500" />
          </div>
          <div className="mt-1.5 font-mono text-2xl font-bold text-emerald-600 dark:text-emerald-400 tabular-nums">
            {safeCount} / {fridges.length}
          </div>
        </div>
        <div className="torus-card rounded-2xl p-4">
          <div className="flex items-center justify-between text-[11px] text-[var(--text-muted)]">
            <span>Open Doors</span>
            <DoorOpen className="h-3.5 w-3.5 text-amber-500" />
          </div>
          <div className="mt-1.5 font-mono text-2xl font-bold text-amber-600 dark:text-amber-400 tabular-nums">
            {openDoors}
          </div>
        </div>
        <div className="torus-card rounded-2xl p-4">
          <div className="flex items-center justify-between text-[11px] text-[var(--text-muted)]">
            <span>Active Alerts</span>
            <AlertTriangle className="h-3.5 w-3.5 text-rose-500" />
          </div>
          <div className="mt-1.5 font-mono text-2xl font-bold text-rose-600 dark:text-rose-400 tabular-nums">
            {alertCount}
          </div>
        </div>
      </div>

      {/* Fridge Unit Cards with Safe-Range Gauge */}
      <div className="grid gap-4 md:grid-cols-3">
        {fridges.map((unit) => {
          const outOfRange =
            unit.temperature_c < unit.target_min || unit.temperature_c > unit.target_max;
          const span = Math.max(4, unit.target_max - unit.target_min);
          const gaugeMin = unit.target_min - span * 0.5;
          const gaugeMax = unit.target_max + span * 0.5;
          const markerPct = Math.max(
            4,
            Math.min(96, ((unit.temperature_c - gaugeMin) / (gaugeMax - gaugeMin)) * 100)
          );
          const safeLeftPct = ((unit.target_min - gaugeMin) / (gaugeMax - gaugeMin)) * 100;
          const safeWidthPct = ((unit.target_max - unit.target_min) / (gaugeMax - gaugeMin)) * 100;

          return (
            <article
              key={unit.id}
              className={`torus-card rounded-2xl p-5 flex flex-col justify-between gap-4 ${
                unit.alert ? 'border-amber-500/40' : ''
              }`}
            >
              <div>
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="text-sm font-semibold text-[var(--text-primary)]">
                      {unit.name}
                    </div>
                    <div className="text-[11px] text-[var(--text-muted)]">
                      {kindLabel(unit.kind)} · {unit.location}
                    </div>
                  </div>
                  <Thermometer
                    className={`h-4 w-4 ${outOfRange ? 'text-rose-500' : 'text-emerald-500'}`}
                  />
                </div>

                <div className="mt-4 flex items-baseline gap-2">
                  <span
                    className={`font-mono text-3xl font-bold tabular-nums ${
                      outOfRange
                        ? 'text-rose-600 dark:text-rose-400'
                        : 'text-[var(--text-primary)]'
                    }`}
                  >
                    {unit.temperature_c.toFixed(1)}°C
                  </span>
                  <span className="text-[11px] text-[var(--text-muted)]">
                    Safe {unit.target_min}° to {unit.target_max}°C
                  </span>
                </div>

                {/* Visual Safe-Range Thermal Gauge */}
                <div className="mt-3 space-y-1">
                  <div className="relative h-2.5 w-full rounded-full bg-[var(--chart-bar-muted)] overflow-hidden">
                    <div
                      className="absolute inset-y-0 bg-emerald-500/35"
                      style={{ left: `${safeLeftPct}%`, width: `${safeWidthPct}%` }}
                    />
                    <div
                      className={`absolute top-0 bottom-0 w-2 -ml-1 rounded-full ${
                        outOfRange ? 'bg-rose-500' : 'bg-emerald-500'
                      }`}
                      style={{ left: `${markerPct}%` }}
                    />
                  </div>
                  <div className="flex justify-between font-mono text-[10px] text-[var(--text-muted)]">
                    <span>{unit.target_min}°C</span>
                    <span>Target Zone</span>
                    <span>{unit.target_max}°C</span>
                  </div>
                </div>
              </div>

              <div className="space-y-2.5 pt-3 border-t border-[var(--border-hairline)]">
                <div className="flex items-center justify-between gap-2">
                  <span
                    className={`rounded-full px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide ${
                      unit.door_open
                        ? 'bg-amber-500/15 text-amber-700 dark:text-amber-300'
                        : 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                    }`}
                  >
                    {unit.door_open ? 'Door Open' : 'Door Closed'}
                  </span>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void toggleDoor(unit)}
                    className="rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-elevated)] px-2.5 py-1 text-[11px] font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] disabled:opacity-40 cursor-pointer"
                  >
                    {unit.door_open ? 'Mark Closed' : 'Mark Open'}
                  </button>
                </div>

                {unit.alert && (
                  <div className="flex items-center gap-1.5 rounded-xl bg-amber-500/12 px-2.5 py-1.5 text-[11px] font-medium text-amber-700 dark:text-amber-300">
                    <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                    <span>{unit.alert}</span>
                  </div>
                )}
              </div>
            </article>
          );
        })}
      </div>

      {/* Protected Perishable Stock */}
      {coldChainSkus.length > 0 && (
        <section className="torus-card rounded-2xl p-5">
          <div className="flex items-center justify-between mb-3">
            <div>
              <h2 className="text-sm font-semibold text-[var(--text-primary)]">
                Cold-Chain Perishables Protected ({coldChainSkus.length} SKUs)
              </h2>
              <p className="text-[11px] text-[var(--text-muted)]">
                Dairy &amp; chilled beverages currently monitored by your fridge sensors.
              </p>
            </div>
            <Link
              href="/inventory"
              className="text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
            >
              View Inventory →
            </Link>
          </div>
          <div className="flex flex-wrap gap-2">
            {coldChainSkus.map((s) => (
              <span
                key={s.id}
                className={`rounded-xl border px-3 py-1.5 text-xs ${
                  s.has_expiring_tomorrow
                    ? 'border-amber-500/35 bg-amber-500/10 text-amber-700 dark:text-amber-300'
                    : 'border-[var(--border-hairline)] bg-[var(--bg-elevated)] text-[var(--text-secondary)]'
                }`}
              >
                {s.name} ·{' '}
                <strong className="font-mono">
                  {s.total_stock} {s.base_unit}
                </strong>
              </span>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
