'use client';

import React from 'react';

export function PageSkeleton({
  titleWidth = 'w-52',
  cards = 4,
  rows = 6,
}: {
  titleWidth?: string;
  cards?: number;
  rows?: number;
}) {
  return (
    <div className="space-y-6 pb-16 animate-pulse" aria-busy="true" aria-label="Loading store data">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div className="space-y-2">
          <div className={`h-6 ${titleWidth} rounded-lg bg-[var(--bg-hover)]`} />
          <div className="h-3.5 w-72 max-w-full rounded-md bg-[var(--bg-hover)] opacity-70" />
        </div>
        <div className="flex items-center gap-2">
          <div className="h-9 w-28 rounded-lg bg-[var(--bg-hover)]" />
          <div className="h-9 w-28 rounded-lg bg-[var(--bg-hover)]" />
        </div>
      </div>

      {cards > 0 && (
        <div
          className={`grid grid-cols-2 ${
            cards === 3 ? 'lg:grid-cols-3' : 'lg:grid-cols-4'
          } gap-3`}
        >
          {Array.from({ length: cards }).map((_, i) => (
            <div key={i} className="torus-card rounded-xl p-4 space-y-2.5">
              <div className="h-3 w-24 rounded bg-[var(--bg-hover)]" />
              <div className="h-6 w-20 rounded bg-[var(--bg-hover)]" />
            </div>
          ))}
        </div>
      )}

      <div className="torus-card rounded-xl overflow-hidden">
        <div className="border-b border-[var(--border-hairline)] px-4 py-3 flex items-center justify-between gap-3">
          <div className="h-4 w-44 rounded bg-[var(--bg-hover)]" />
          <div className="h-7 w-40 rounded-lg bg-[var(--bg-hover)]" />
        </div>
        <div className="divide-y divide-[var(--border-hairline)]">
          {Array.from({ length: rows }).map((_, idx) => (
            <div key={idx} className="flex items-center justify-between gap-4 px-4 py-3.5">
              <div className="flex-1 space-y-1.5">
                <div className="h-3.5 w-48 max-w-[65%] rounded bg-[var(--bg-hover)]" />
                <div className="h-2.5 w-32 rounded bg-[var(--bg-hover)] opacity-60" />
              </div>
              <div className="h-4 w-16 rounded bg-[var(--bg-hover)]" />
              <div className="h-7 w-20 rounded-md bg-[var(--bg-hover)]" />
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
