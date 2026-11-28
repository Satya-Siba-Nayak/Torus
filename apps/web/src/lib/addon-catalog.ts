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
    name: 'QR & Barcode Auto-Billing',
    sidebarLabel: 'Barcode POS',
    href: '/addons/scanner',
    tag: 'POS & Billing',
    badge: 'New',
    summary:
      'Scan incoming product QR codes or EAN barcodes via camera or USB gun to auto-bill with FEFO stock deduction & MRP-inclusive GST.',
    highlights: [
      'Live camera QR/EAN scanner + USB barcode gun support',
      'Instant Auto-Bill mode or multi-item cart checkout',
      'Auto-generates CBIC GST 2.0 invoice + FEFO deduction',
    ],
    icon: ScanBarcode,
  },
  {
    id: 'cctv',
    name: 'CCTV Floor Intelligence',
    sidebarLabel: 'CCTV Floor',
    href: '/addons/cctv',
    tag: 'Vision',
    summary:
      'Live shelf attention heatmaps, shopper dwell time analytics, and unpaid walk-out alerts synced with your billing ledger.',
    highlights: [
      'Multi-camera floor zone overlays & live auto-watch',
      'Product dwell time ranking across store aisles',
      'Walk-out alert matching against recent POS bills',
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
    name: 'Cold-Chain Fridge Watch',
    sidebarLabel: 'Fridge Watch',
    href: '/addons/fridges',
    tag: 'Cold Chain',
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
