'use client';

import React from 'react';

export function DashboardSkeleton() {
  return (
    <div className="space-y-6 pb-16 animate-pulse" aria-label="Loading dashboard">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div className="space-y-2">
          <div className="h-3 w-28 rounded bg-[var(--chart-bar-muted)]" />
          <div className="h-8 w-64 rounded-lg bg-[var(--chart-bar-muted)]" />
          <div className="h-3.5 w-80 max-w-full rounded bg-[var(--chart-bar-muted)]" />
        </div>
        <div className="flex items-center gap-2">
          <div className="h-9 w-36 rounded-xl bg-[var(--chart-bar-muted)]" />
          <div className="h-9 w-28 rounded-xl bg-[var(--chart-bar-muted)]" />
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="torus-card rounded-2xl p-5 space-y-4">
            <div className="flex justify-between">
              <div className="h-3 w-24 rounded bg-[var(--chart-bar-muted)]" />
              <div className="h-7 w-7 rounded-lg bg-[var(--chart-bar-muted)]" />
            </div>
            <div className="flex items-end justify-between">
              <div className="space-y-2">
                <div className="h-7 w-24 rounded bg-[var(--chart-bar-muted)]" />
                <div className="h-3 w-28 rounded bg-[var(--chart-bar-muted)]" />
              </div>
              <div className="h-7 w-20 rounded bg-[var(--chart-bar-muted)]" />
            </div>
          </div>
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="torus-card lg:col-span-8 rounded-2xl p-5 h-[310px]" />
        <div className="torus-card lg:col-span-4 rounded-2xl p-5 h-[310px]" />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="torus-card lg:col-span-8 rounded-2xl p-5 h-[240px]" />
        <div className="torus-card lg:col-span-4 rounded-2xl p-5 h-[240px]" />
      </div>
    </div>
  );
}
