'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Calendar, ChevronLeft, ChevronRight, RotateCcw } from 'lucide-react';
import { useLanguage } from '@/components/LanguageProvider';
import { translateUiPhrase } from '@/lib/i18n';

export function toLocalIsoDate(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function parseLocalIsoDate(iso: string): Date {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y, (m || 1) - 1, d || 1, 12, 0, 0, 0);
}

export function addDaysIso(iso: string, days: number): string {
  const d = parseLocalIsoDate(iso);
  d.setDate(d.getDate() + days);
  return toLocalIsoDate(d);
}

interface DateRangePickerProps {
  startDate: string | null;
  rangeDays: 14 | 7;
  chartStartDate?: string;
  chartEndDate?: string;
  activeSalesDays?: Set<string>;
  onRangeChange?: (days: 14 | 7) => void;
  onSelectStartDate: (isoDate: string) => void;
  onReset: () => void;
}

const WEEKDAYS = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'];

export function DateRangePicker({
  startDate,
  rangeDays,
  chartStartDate,
  chartEndDate,
  activeSalesDays,
  onRangeChange,
  onSelectStartDate,
  onReset,
}: DateRangePickerProps) {
  const { lang } = useLanguage();
  const locale = lang === 'hi' ? 'hi-IN' : lang === 'mr' ? 'mr-IN' : 'en-IN';
  const [open, setOpen] = useState(false);
  const [hoveredDay, setHoveredDay] = useState<string | null>(null);
  const rootRef = useRef<HTMLDivElement | null>(null);

  const todayIso = toLocalIsoDate(new Date());

  const weekdayLabels = useMemo(() => {
    if (lang === 'en') return WEEKDAYS;
    // 2026-11-01 is Sunday
    return Array.from({ length: 7 }, (_, idx) =>
      new Date(2026, 10, 1 + idx, 12).toLocaleDateString(locale, { weekday: 'short' })
    );
  }, [lang, locale]);

  const initialMonth = useMemo(() => {
    const base = startDate ? parseLocalIsoDate(startDate) : new Date();
    return new Date(base.getFullYear(), base.getMonth(), 1, 12, 0, 0, 0);
  }, [startDate]);

  const [viewMonth, setViewMonth] = useState<Date>(initialMonth);

  useEffect(() => {
    if (open) {
      setViewMonth(initialMonth);
    }
  }, [open, initialMonth]);

  useEffect(() => {
    if (!open) return;
    const handleClickOutside = (e: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [open]);

  const dateRangeLabel = useMemo(() => {
    const fmt = (d: Date) => d.toLocaleDateString(locale, { month: 'short', day: 'numeric' });
    const startIso = chartStartDate ?? startDate ?? addDaysIso(todayIso, -(rangeDays - 1));
    const endIso =
      chartEndDate ?? (startDate ? addDaysIso(startDate, rangeDays - 1) : todayIso);
    const start = parseLocalIsoDate(startIso);
    const end = parseLocalIsoDate(endIso);
    return `${fmt(start)} – ${fmt(end)}, ${end.getFullYear()}`;
  }, [startDate, rangeDays, chartStartDate, chartEndDate, todayIso, locale]);

  const calendarCells = useMemo(() => {
    const year = viewMonth.getFullYear();
    const month = viewMonth.getMonth();
    const firstWeekday = new Date(year, month, 1, 12).getDay();
    const daysInMonth = new Date(year, month + 1, 0, 12).getDate();
    const totalCells = Math.ceil((firstWeekday + daysInMonth) / 7) * 7;

    return Array.from({ length: totalCells }).map((_, idx) => {
      const d = new Date(year, month, 1 - firstWeekday + idx, 12);
      const iso = toLocalIsoDate(d);
      return {
        iso,
        dayNum: d.getDate(),
        inCurrentMonth: d.getMonth() === month,
      };
    });
  }, [viewMonth]);

  const defaultStart = chartStartDate ?? addDaysIso(todayIso, -(rangeDays - 1));
  const defaultEnd = chartEndDate ?? todayIso;
  const previewStart = hoveredDay ?? startDate ?? defaultStart;
  const previewEnd =
    hoveredDay !== null
      ? addDaysIso(hoveredDay, rangeDays - 1)
      : startDate !== null
        ? addDaysIso(startDate, rangeDays - 1)
        : defaultEnd;

  return (
    <div ref={rootRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        aria-haspopup="dialog"
        className={`torus-card inline-flex items-center gap-2 rounded-xl px-3 py-2 text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-colors cursor-pointer ${
          startDate ? 'border-emerald-500/45' : ''
        }`}
      >
        <Calendar className="h-3.5 w-3.5 text-[var(--text-muted)]" />
        <span>{dateRangeLabel}</span>
      </button>

      {open && (
        <div
          role="dialog"
          aria-label={`Choose starting day for ${rangeDays}-day stats`}
          className="torus-card absolute left-0 md:left-auto md:right-0 top-full mt-2 z-30 w-[276px] max-w-[calc(100vw-2rem)] rounded-2xl p-3 shadow-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)]"
        >
          {/* Synced 14d / 7d selector aligned with Sales Activity */}
          {onRangeChange && (
            <div className="mb-2.5 flex items-center justify-between gap-2 pb-2 border-b border-[var(--border-hairline)]">
              <span className="text-[10px] font-medium text-[var(--text-muted)]">
                {translateUiPhrase('Sales Activity', lang)}
              </span>
              <div
                className="grid grid-cols-2 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-elevated)] p-0.5 text-[10px] font-medium"
                role="group"
                aria-label="Select 7 or 14 day range"
              >
                <button
                  type="button"
                  onClick={() => onRangeChange(14)}
                  className={`rounded-md px-2 py-0.5 transition-colors cursor-pointer ${
                    rangeDays === 14
                      ? 'bg-emerald-600 text-white dark:bg-emerald-500 dark:text-zinc-950 font-semibold'
                      : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  14d
                </button>
                <button
                  type="button"
                  onClick={() => onRangeChange(7)}
                  className={`rounded-md px-2 py-0.5 transition-colors cursor-pointer ${
                    rangeDays === 7
                      ? 'bg-emerald-600 text-white dark:bg-emerald-500 dark:text-zinc-950 font-semibold'
                      : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  7d
                </button>
              </div>
            </div>
          )}

          <div className="flex items-center justify-between pb-2">
            <button
              type="button"
              onClick={() =>
                setViewMonth((m) => new Date(m.getFullYear(), m.getMonth() - 1, 1, 12))
              }
              aria-label={translateUiPhrase('Previous month', lang)}
              className="rounded-lg p-1 text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] cursor-pointer"
            >
              <ChevronLeft className="h-3.5 w-3.5" />
            </button>
            <span className="text-xs font-semibold text-[var(--text-primary)]">
              {viewMonth.toLocaleDateString(locale, { month: 'long', year: 'numeric' })}
            </span>
            <button
              type="button"
              onClick={() =>
                setViewMonth((m) => new Date(m.getFullYear(), m.getMonth() + 1, 1, 12))
              }
              aria-label={translateUiPhrase('Next month', lang)}
              className="rounded-lg p-1 text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] cursor-pointer"
            >
              <ChevronRight className="h-3.5 w-3.5" />
            </button>
          </div>

          <div className="grid grid-cols-7 gap-0.5 text-center text-[10px] font-medium text-[var(--text-muted)] pb-1">
            {weekdayLabels.map((wd, idx) => (
              <div key={`${wd}-${idx}`} className="py-1 truncate">
                {wd}
              </div>
            ))}
          </div>

          <div
            className="grid grid-cols-7 gap-0.5"
            onMouseLeave={() => setHoveredDay(null)}
          >
            {calendarCells.map((cell) => {
              const isStart = cell.iso === previewStart;
              const isEnd = cell.iso === previewEnd;
              const isInRange = cell.iso >= previewStart && cell.iso <= previewEnd;
              const isToday = cell.iso === todayIso;
              const hasSales = Boolean(activeSalesDays?.has(cell.iso));

              return (
                <button
                  key={cell.iso}
                  type="button"
                  onMouseEnter={() => setHoveredDay(cell.iso)}
                  onClick={() => {
                    onSelectStartDate(cell.iso);
                    setOpen(false);
                  }}
                  aria-pressed={isInRange}
                  className={`relative h-7 w-full rounded-lg font-mono text-[11px] tabular-nums transition-colors cursor-pointer flex items-center justify-center ${
                    isStart || isEnd
                      ? 'bg-emerald-600 text-white dark:bg-emerald-500 dark:text-zinc-950 font-semibold shadow-xs'
                      : isInRange
                        ? 'bg-emerald-500/20 text-emerald-950 dark:bg-emerald-500/25 dark:text-emerald-100 font-medium border border-emerald-600/25 dark:border-emerald-400/25'
                        : cell.inCurrentMonth
                          ? 'text-[var(--text-primary)] hover:bg-[var(--bg-hover)]'
                          : 'text-[var(--text-muted)] opacity-50 hover:bg-[var(--bg-hover)]'
                  } ${isToday && !(isStart || isEnd) ? 'ring-1 ring-[var(--border-strong)]' : ''}`}
                >
                  <span>{cell.dayNum}</span>
                  {hasSales && (
                    <span
                      className={`absolute bottom-0.5 h-1 w-1 rounded-full ${
                        isStart || isEnd
                          ? 'bg-white dark:bg-zinc-950'
                          : 'bg-emerald-600 dark:bg-emerald-400'
                      }`}
                    />
                  )}
                </button>
              );
            })}
          </div>

          <div className="mt-2.5 pt-2 border-t border-[var(--border-hairline)] flex items-center justify-between gap-2 text-[10px] text-[var(--text-muted)]">
            <span className="truncate">
              {hoveredDay === null && startDate === null
                ? translateUiPhrase(
                    rangeDays === 14 ? '14-day range highlighted' : '7-day range highlighted',
                    lang
                  )
                : translateUiPhrase(
                    rangeDays === 14
                      ? 'Pick start day (next 14 days)'
                      : 'Pick start day (next 7 days)',
                    lang
                  )}
            </span>
            {startDate ? (
              <button
                type="button"
                onClick={() => {
                  onReset();
                  setOpen(false);
                }}
                className="inline-flex shrink-0 items-center gap-1 rounded-md px-1.5 py-0.5 font-medium text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] cursor-pointer"
              >
                <RotateCcw className="h-2.5 w-2.5" />
                {translateUiPhrase('Reset', lang)}
              </button>
            ) : (
              <span className="inline-flex shrink-0 items-center gap-1 text-[10px]">
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                {translateUiPhrase('Sales recorded', lang)}
              </span>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
