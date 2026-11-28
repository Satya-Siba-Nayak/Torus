'use client';

import React from 'react';
import { Store } from 'lucide-react';
import {
  ADDON_CATALOG,
  installAddon,
  removeAddon,
  useInstalledAddons,
} from '@/lib/addon-catalog';

export default function AddonMarketplacePage() {
  const installed = useInstalledAddons();

  return (
    <div className="space-y-6 pb-16">
      <div>
        <div className="mb-2 inline-flex items-center gap-2 text-[11px] uppercase tracking-[0.08em] text-zinc-500">
          <Store className="h-3.5 w-3.5" />
          Marketplace
        </div>
        <h1 className="text-xl font-semibold tracking-[-0.02em] text-zinc-100">Add a service</h1>
        <p className="mt-1 max-w-2xl text-xs text-zinc-500">
          Browse shop services here. Add one and it shows up in the sidebar. Remove it and the
          sidebar entry goes away.
        </p>
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        {ADDON_CATALOG.map((addon) => {
          const added = installed.includes(addon.id);
          const Icon = addon.icon;
          return (
            <article
              key={addon.id}
              className="flex flex-col rounded-2xl border border-white/[0.07] bg-[#121216] p-4"
            >
              <div className="flex items-start gap-3">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-white/[0.08] bg-[#17171C]">
                  <Icon className="h-4 w-4 text-zinc-200" strokeWidth={1.75} />
                </div>
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <h2 className="text-sm font-medium text-zinc-100">{addon.name}</h2>
                    <span className="rounded-full border border-white/10 px-2 py-0.5 text-[10px] uppercase tracking-wide text-zinc-500">
                      {addon.tag}
                    </span>
                  </div>
                  <p className="mt-1 text-xs leading-relaxed text-zinc-500">{addon.summary}</p>
                </div>
              </div>
              <div className="mt-4 flex items-center justify-between">
                <span className="text-[11px] text-zinc-500">
                  {added ? 'In your sidebar' : 'Not added'}
                </span>
                {added ? (
                  <button
                    type="button"
                    onClick={() => removeAddon(addon.id)}
                    className="rounded-lg border border-white/10 px-3 py-1.5 text-xs font-medium text-zinc-300 hover:bg-white/[0.04] cursor-pointer"
                  >
                    Remove
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => installAddon(addon.id)}
                    className="rounded-lg bg-zinc-100 px-3 py-1.5 text-xs font-semibold text-zinc-950 hover:bg-white cursor-pointer"
                  >
                    Add
                  </button>
                )}
              </div>
            </article>
          );
        })}
      </div>
    </div>
  );
}
