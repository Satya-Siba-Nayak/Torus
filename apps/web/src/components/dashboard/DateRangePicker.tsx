'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Calendar, ChevronLeft, ChevronRight, RotateCcw } from 'lucide-react';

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
  onSelectStartDate: (isoDate: string) => void;
  onReset: () => void;
}

const WEEKDAYS = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'];

export function DateRangePicker({
  startDate,
  rangeDays,
  onSelectStartDate,
  onReset,
}: DateRangePickerProps) {
  const [open, setOpen] = useState(false);
  const [hoveredDay, setHoveredDay] = useState<string | null>(null);
  const rootRef = useRef<HTMLDivElement | null>(null);

  const todayIso = toLocalIsoDate(new Date());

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
    const fmt = (d: Date) => d.toLocaleDateString('en-IN', { month: 'short', day: 'numeric' });
    if (startDate) {
      const start = parseLocalIsoDate(startDate);
      const end = parseLocalIsoDate(addDaysIso(startDate, 6));
      return `${fmt(start)} – ${fmt(end)}, ${end.getFullYear()}`;
    }
    const now = new Date();
    const start = new Date(now.getFullYear(), now.getMonth(), now.getDate() - (rangeDays - 1), 12);
    return `${fmt(start)} – ${fmt(now)}, ${now.getFullYear()}`;
  }, [startDate, rangeDays]);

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

  const previewStart = hoveredDay ?? startDate;
  const previewEnd = previewStart ? addDaysIso(previewStart, 6) : null;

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
          aria-label="Choose starting day for 7-day stats"
          className="torus-card absolute left-0 md:left-auto md:right-0 top-full mt-2 z-30 w-[264px] rounded-2xl p-3 shadow-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)]"
        >
          <div className="flex items-center justify-between pb-2">
            <button
              type="button"
              onClick={() =>
                setViewMonth((m) => new Date(m.getFullYear(), m.getMonth() - 1, 1, 12))
              }
              aria-label="Previous month"
              className="rounded-lg p-1 text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] cursor-pointer"
            >
              <ChevronLeft className="h-3.5 w-3.5" />
            </button>
            <span className="text-xs font-semibold text-[var(--text-primary)]">
              {viewMonth.toLocaleDateString('en-IN', { month: 'long', year: 'numeric' })}
            </span>
            <button
              type="button"
              onClick={() =>
                setViewMonth((m) => new Date(m.getFullYear(), m.getMonth() + 1, 1, 12))
              }
              aria-label="Next month"
              className="rounded-lg p-1 text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] cursor-pointer"
            >
              <ChevronRight className="h-3.5 w-3.5" />
            </button>
          </div>

          <div className="grid grid-cols-7 gap-0.5 text-center text-[10px] font-medium text-[var(--text-muted)] pb-1">
            {WEEKDAYS.map((wd) => (
              <div key={wd} className="py-1">
                {wd}
              </div>
            ))}
          </div>

          <div
            className="grid grid-cols-7 gap-0.5"
            onMouseLeave={() => setHoveredDay(null)}
          >
            {calendarCells.map((cell) => {
              const isStart = previewStart === cell.iso;
              const isInRange =
                previewStart !== null &&
                previewEnd !== null &&
                cell.iso >= previewStart &&
                cell.iso <= previewEnd;
              const isToday = cell.iso === todayIso;

              return (
                <button
                  key={cell.iso}
                  type="button"
                  onMouseEnter={() => setHoveredDay(cell.iso)}
                  onClick={() => {
                    onSelectStartDate(cell.iso);
                    setOpen(false);
                  }}
                  className={`h-7 w-full rounded-lg font-mono text-[11px] tabular-nums transition-colors cursor-pointer flex items-center justify-center ${
                    isStart
                      ? 'bg-emerald-500 font-semibold text-white'
                      : isInRange
                        ? 'bg-emerald-500/20 text-[var(--text-primary)]'
                        : cell.inCurrentMonth
                          ? 'text-[var(--text-primary)] hover:bg-[var(--bg-hover)]'
                          : 'text-[var(--text-muted)] opacity-50 hover:bg-[var(--bg-hover)]'
                  } ${isToday && !isStart ? 'ring-1 ring-[var(--border-strong)]' : ''}`}
                >
                  {cell.dayNum}
                </button>
              );
            })}
          </div>

          <div className="mt-2.5 pt-2 border-t border-[var(--border-hairline)] flex items-center justify-between gap-2 text-[10px] text-[var(--text-muted)]">
            <span>Pick start day (next 7 days)</span>
            {startDate && (
              <button
                type="button"
                onClick={() => {
                  onReset();
                  setOpen(false);
                }}
                className="inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 font-medium text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] cursor-pointer"
              >
                <RotateCcw className="h-2.5 w-2.5" />
                Reset
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
