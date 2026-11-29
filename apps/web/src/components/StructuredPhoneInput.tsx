'use client';

import React from 'react';
import { COUNTRY_CALLING_CODES } from '@torus/shared';

interface StructuredPhoneInputProps {
  countryCode: string;
  phoneNumber: string;
  onCountryCodeChange: (code: string) => void;
  onPhoneNumberChange: (digits: string) => void;
  error?: string | null;
  required?: boolean;
  label?: React.ReactNode;
  id?: string;
}

const ALLOWED_CONTROL_KEYS = new Set([
  'Backspace',
  'Delete',
  'Tab',
  'Escape',
  'Enter',
  'ArrowLeft',
  'ArrowRight',
  'ArrowUp',
  'ArrowDown',
  'Home',
  'End',
]);

export function StructuredPhoneInput({
  countryCode,
  phoneNumber,
  onCountryCodeChange,
  onPhoneNumberChange,
  error,
  required = false,
  label,
  id,
}: StructuredPhoneInputProps) {
  const hasKnownCode = COUNTRY_CALLING_CODES.some((c) => c.code === countryCode);
  const digits = phoneNumber.replace(/\D/g, '').slice(0, 10);

  return (
    <div className="space-y-1">
      {label && (
        <label
          htmlFor={id}
          className="flex items-center justify-between text-xs font-medium text-[var(--text-secondary)]"
        >
          <span>{label}</span>
          <span
            className={`font-mono text-[10px] tabular-nums ${
              digits.length === 10
                ? 'text-emerald-600 dark:text-emerald-400'
                : 'text-[var(--text-muted)]'
            }`}
          >
            {digits.length}/10
          </span>
        </label>
      )}
      <div
        className={`flex items-stretch overflow-hidden rounded-lg border bg-[var(--bg-input)] transition-colors ${
          error
            ? 'border-rose-500/70 focus-within:border-rose-500'
            : 'border-[var(--border-hairline)] focus-within:border-[var(--border-strong)]'
        }`}
      >
        <select
          aria-label="Country code"
          value={countryCode}
          onChange={(e) => onCountryCodeChange(e.target.value)}
          className="border-r border-[var(--border-hairline)] bg-transparent px-2 py-2 font-mono text-xs text-[var(--text-primary)] focus:outline-none cursor-pointer shrink-0"
        >
          {!hasKnownCode && countryCode && (
            <option value={countryCode} className="bg-[var(--bg-surface)]">
              {countryCode}
            </option>
          )}
          {COUNTRY_CALLING_CODES.map((c) => (
            <option key={c.code} value={c.code} className="bg-[var(--bg-surface)]">
              {c.country} {c.code}
            </option>
          ))}
        </select>
        <input
          id={id}
          type="tel"
          inputMode="numeric"
          pattern="[0-9]{10}"
          maxLength={10}
          required={required}
          value={digits}
          onKeyDown={(e) => {
            if (e.ctrlKey || e.metaKey || e.altKey) return;
            if (ALLOWED_CONTROL_KEYS.has(e.key)) return;
            if (!/^\d$/.test(e.key)) {
              e.preventDefault();
            }
          }}
          onChange={(e) => {
            const cleaned = e.target.value.replace(/\D/g, '').slice(0, 10);
            onPhoneNumberChange(cleaned);
          }}
          placeholder="9870011122"
          aria-invalid={Boolean(error)}
          className="min-w-0 flex-1 bg-transparent px-2.5 py-2 font-mono text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none"
        />
      </div>
      {error && (
        <p role="alert" className="text-[11px] font-medium text-rose-600 dark:text-rose-400">
          {error}
        </p>
      )}
    </div>
  );
}
