'use client';

import { useEffect, useState } from 'react';
import { Cctv, Clock3, Thermometer, type LucideIcon } from 'lucide-react';

export type AddonId = 'cctv' | 'staff' | 'fridges';

export interface AddonListing {
  id: AddonId;
  name: string;
  sidebarLabel: string;
  href: string;
  tag: string;
  summary: string;
  icon: LucideIcon;
}

export const ADDON_CATALOG: AddonListing[] = [
  {
    id: 'cctv',
    name: 'CCTV Floor',
    sidebarLabel: 'CCTV',
    href: '/addons/cctv',
    tag: 'Vision',
    summary: 'Shelf attention, dwell time, and unpaid walk-outs from the shop cameras.',
    icon: Cctv,
  },
  {
    id: 'staff',
    name: 'Employee Log',
    sidebarLabel: 'Employee Log',
    href: '/addons/staff',
    tag: 'Staff',
    summary: 'Add staff and record when each person signs in and signs out.',
    icon: Clock3,
  },
  {
    id: 'fridges',
    name: 'Fridge Watch',
    sidebarLabel: 'Fridge Watch',
    href: '/addons/fridges',
    tag: 'Cold chain',
    summary: 'Fridge temperatures, which doors are open, and readings outside the safe range.',
    icon: Thermometer,
  },
];

const STORAGE_KEY = 'torus_installed_addons_v1';
const CHANGE_EVENT = 'torus-addons-changed';

function isAddonId(value: string): value is AddonId {
  return ADDON_CATALOG.some((addon) => addon.id === value);
}

export function readInstalledAddons(): AddonId[] {
  if (typeof window === 'undefined') return [];
  try {
    const parsed = JSON.parse(window.localStorage.getItem(STORAGE_KEY) || '[]') as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((id): id is AddonId => typeof id === 'string' && isAddonId(id));
  } catch {
    return [];
  }
}

function writeInstalledAddons(ids: AddonId[]) {
  window.localStorage.setItem(STORAGE_KEY, JSON.stringify(ids));
  window.dispatchEvent(new Event(CHANGE_EVENT));
}

export function installAddon(id: AddonId) {
  const current = readInstalledAddons();
  if (current.includes(id)) return;
  writeInstalledAddons([...current, id]);
}

export function removeAddon(id: AddonId) {
  writeInstalledAddons(readInstalledAddons().filter((installed) => installed !== id));
}

export function useInstalledAddons(): AddonId[] {
  const [ids, setIds] = useState<AddonId[]>([]);

  useEffect(() => {
    const sync = () => setIds(readInstalledAddons());
    sync();
    window.addEventListener(CHANGE_EVENT, sync);
    window.addEventListener('storage', sync);
    return () => {
      window.removeEventListener(CHANGE_EVENT, sync);
      window.removeEventListener('storage', sync);
    };
  }, []);

  return ids;
}
