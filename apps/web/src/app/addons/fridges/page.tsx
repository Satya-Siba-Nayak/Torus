'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useShop } from '@/components/ShopProvider';
import { fetchFridges, readFridges, setFridgeDoor, type FridgeUnit } from '@/lib/api';

export default function FridgeAddonPage() {
  const { showToast } = useShop();
  const [fridges, setFridges] = useState<FridgeUnit[]>([]);
  const [busy, setBusy] = useState(false);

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

  const read = async () => {
    setBusy(true);
    try {
      setFridges((await readFridges()).fridges);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Sensor read failed');
    } finally {
      setBusy(false);
    }
  };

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

  return (
    <div className="space-y-6 pb-16">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <Link href="/addons" className="text-[11px] uppercase tracking-[0.08em] text-zinc-500 hover:text-zinc-300">
            Marketplace
          </Link>
          <h1 className="mt-1 text-xl font-semibold tracking-[-0.02em] text-zinc-100">Fridge Watch</h1>
          <p className="mt-1 text-xs text-zinc-500">Temperature and which doors are open.</p>
        </div>
        <button
          type="button"
          disabled={busy}
          onClick={() => void read()}
          className="rounded-lg bg-zinc-100 px-3 py-1.5 text-xs font-semibold text-zinc-950 disabled:opacity-50 cursor-pointer"
        >
          Read sensors
        </button>
      </div>

      <div className="grid gap-3 sm:grid-cols-3">
        {fridges.map((unit) => (
          <article key={unit.id} className="rounded-2xl border border-white/[0.07] bg-[#121216] p-4">
            <div className="text-sm font-medium text-zinc-100">{unit.name}</div>
            <div className="mt-1 text-[11px] text-zinc-500">{unit.location}</div>
            <div className="mt-4 font-mono text-3xl tabular-nums text-zinc-50">{unit.temperature_c.toFixed(1)}°C</div>
            <div className="mt-1 text-[11px] text-zinc-500">
              Safe {unit.target_min}° to {unit.target_max}°
            </div>
            <div className="mt-3 flex items-center justify-between gap-2">
              <span
                className={`rounded-full px-2 py-0.5 text-[10px] uppercase tracking-wide ${
                  unit.door_open ? 'bg-amber-400/15 text-amber-200' : 'bg-emerald-500/15 text-emerald-200'
                }`}
              >
                {unit.door_open ? 'Door open' : 'Door closed'}
              </span>
              <button
                type="button"
                disabled={busy}
                onClick={() => void toggleDoor(unit)}
                className="rounded-md bg-white/5 px-2 py-1 text-[11px] text-zinc-300 disabled:opacity-40 cursor-pointer"
              >
                {unit.door_open ? 'Mark closed' : 'Mark open'}
              </button>
            </div>
            {unit.alert && <p className="mt-3 text-[11px] text-amber-200">{unit.alert}</p>}
          </article>
        ))}
      </div>
    </div>
  );
}
