import React from 'react';

/**
 * Theme-aware full TORUS wordmark badge.
 * Light theme: black background with white wordmark.
 * Dark theme: white background with black wordmark.
 */
export function TorusWordmarkBadge({ size = 'md' }: { size?: 'sm' | 'md' }) {
  const boxCls = size === 'sm' ? 'h-8 rounded-lg px-2.5' : 'h-9 rounded-xl px-3 py-1.5';
  const imgCls = size === 'sm' ? 'h-4 w-auto' : 'h-5 w-auto';

  return (
    <div
      className={`torus-logo-badge flex shrink-0 items-center justify-center shadow-xs transition-colors ${boxCls}`}
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/logos/torus-white.svg" alt="Torus" className={`torus-logo-light-theme ${imgCls}`} />
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/logos/torus-black.svg" alt="Torus" className={`torus-logo-dark-theme ${imgCls}`} />
    </div>
  );
}

/**
 * Theme-aware square Torus emblem badge (segmented ring mark).
 * Light theme: black background with white mark.
 * Dark theme: white background with black mark.
 */
export function TorusMarkBadge({
  size = 'md',
  className = '',
}: {
  size?: 'sm' | 'md' | 'lg';
  className?: string;
}) {
  const boxCls =
    size === 'sm'
      ? 'h-8 w-8 rounded-xl'
      : size === 'lg'
        ? 'h-11 w-11 rounded-2xl'
        : 'h-9 w-9 rounded-xl';
  const imgCls = size === 'sm' ? 'h-5 w-5' : size === 'lg' ? 'h-7 w-7' : 'h-5 w-5';

  return (
    <div
      className={`torus-logo-badge inline-flex shrink-0 items-center justify-center shadow-xs transition-colors ${boxCls} ${className}`}
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src="/logos/torus-mark-white.svg"
        alt="Torus"
        className={`torus-logo-light-theme ${imgCls}`}
      />
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src="/logos/torus-mark-black.svg"
        alt="Torus"
        className={`torus-logo-dark-theme ${imgCls}`}
      />
    </div>
  );
}
