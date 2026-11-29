'use client';

import { useEffect, useState } from 'react';
import {
  Cctv,
  Clock3,
  ScanBarcode,
  Thermometer,
  type LucideIcon,
} from 'lucide-react';

export type AddonId = 'scanner' | 'cctv' | 'staff' | 'fridges';

export interface AddonListing {
  id: AddonId;
  name: string;
  sidebarLabel: string;
  href: string;
  tag: string;
  summary: string;
  highlights: string[];
  badge?: string;
  icon: LucideIcon;
}

export const ADDON_CATALOG: AddonListing[] = [
  {
    id: 'scanner',
    name: 'Barcode billing',
    sidebarLabel: 'Barcode bill',
    href: '/addons/scanner',
    tag: 'Billing',
    badge: 'New',
    summary:
      'Scan a product barcode with the camera or a gun. The bill is made, stock comes off the oldest batch, and the price includes GST.',
    highlights: [
      'Camera scanner and barcode gun',
      'Bill right away, or add several items to a cart',
      'Makes a GST bill and takes stock from the oldest batch',
    ],
    icon: ScanBarcode,
  },
  {
    id: 'cctv',
    name: 'Shop cameras',
    sidebarLabel: 'Cameras',
    href: '/addons/cctv',
    tag: 'Cameras',
    summary:
      'See which shelves people look at, how long they stand there, and get an alert if someone leaves without paying.',
    highlights: [
      'Several cameras, with live watching',
      'Which products people stand near the longest',
      'Match a walk-out alert to recent bills',
    ],
    icon: Cctv,
  },
  {
    id: 'staff',
    name: 'Employee Shift & Punch Log',
    sidebarLabel: 'Employee Log',
    href: '/addons/staff',
    tag: 'Staff',
    summary:
      'Track staff attendance, live on-shift headcount, role assignments, and timestamped sign-in / sign-out logs.',
    highlights: [
      'Live on-shift counter & active duration indicators',
      'One-tap Sign In / Sign Out for counter & stock staff',
      'Role-tagged attendance ledger & search filter',
    ],
    icon: Clock3,
  },
  {
    id: 'fridges',
    name: 'Fridge watch',
    sidebarLabel: 'Fridge watch',
    href: '/addons/fridges',
    tag: 'Fridge',
    summary:
      'Monitor chiller & freezer temperatures, open-door warnings, and safe-range gauges protecting expiring Dairy & Bakery stock.',
    highlights: [
      'Live safe-range temperature gauge bars per unit',
      'Door-open & thermal breach alerting with auto-poll',
      'Linked perishable dairy & beverage risk visibility',
    ],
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
