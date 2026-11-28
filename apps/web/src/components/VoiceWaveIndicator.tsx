'use client';

import React from 'react';
import { Mic, Sparkles, Square } from 'lucide-react';

interface VoiceWaveIndicatorProps {
  mode: 'listening' | 'transcribing' | 'processing';
  liveTranscript?: string;
  levels?: number[];
  compact?: boolean;
  onStop?: () => void;
}

const DEFAULT_BARS = [0.35, 0.72, 0.52, 0.95, 0.6, 0.85, 0.45, 0.9, 0.68, 0.5, 0.78, 0.4];

export function VoiceWaveIndicator({
  mode,
  liveTranscript,
  levels,
  compact = false,
  onStop,
}: VoiceWaveIndicatorProps) {
  const bars = levels && levels.length > 0 ? levels : DEFAULT_BARS;

  if (mode === 'listening') {
    return (
      <div
        className={`torus-card rounded-2xl border border-emerald-500/35 bg-emerald-500/[0.06] ${
          compact ? 'px-3 py-2' : 'px-4 py-3'
        } flex flex-col gap-2 transition-all`}
      >
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="relative flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-emerald-500 text-white shadow-sm">
              <span className="animate-pulse-subtle absolute inset-0 rounded-full border-2 border-emerald-400" />
              <Mic className="h-3.5 w-3.5" />
            </span>

            {/* Animated Audio Equalizer Bars */}
            <div className="flex items-center gap-[3px] h-6" aria-hidden="true">
              {bars.map((lvl, idx) => (
                <span
                  key={idx}
                  className={`w-[3px] rounded-full bg-emerald-500 transition-all duration-100 ${
                    levels ? '' : 'animate-voice-bar'
                  }`}
                  style={{
                    height: levels
                      ? `${Math.max(22, Math.min(100, Math.round(lvl * 100)))}%`
                      : `${Math.round(45 + (idx % 4) * 14)}%`,
                    animationDelay: levels ? undefined : `${idx * 75}ms`,
                  }}
                />
              ))}
            </div>

            <div className="min-w-0">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-emerald-700 dark:text-emerald-300">
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-500 animate-ping" />
                <span>Listening — speak clearly</span>
              </div>
              {!compact && (
                <p className="text-[11px] text-[var(--text-muted)] truncate">
                  {liveTranscript
                    ? `“${liveTranscript}”`
                    : 'Transcribing your voice in real time...'}
                </p>
              )}
            </div>
          </div>

          {onStop && (
            <button
              type="button"
              onClick={onStop}
              className="inline-flex shrink-0 items-center gap-1.5 rounded-xl bg-rose-500 px-2.5 py-1.5 text-[11px] font-semibold text-white hover:bg-rose-600 transition-colors cursor-pointer"
            >
              <Square className="h-2.5 w-2.5 fill-current" />
              Send
            </button>
          )}
        </div>

        {compact && liveTranscript && (
          <div className="rounded-lg bg-black/[0.04] dark:bg-white/[0.05] px-2.5 py-1.5 text-[11px] text-[var(--text-primary)] italic truncate">
            “{liveTranscript}”
          </div>
        )}
      </div>
    );
  }

  // Transcribing or Processing shimmer wave
  return (
    <div
      className={`torus-card rounded-2xl overflow-hidden ${
        compact ? 'px-3 py-2' : 'px-4 py-3'
      } flex items-center gap-3`}
    >
      <div className="relative flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-950">
        <Sparkles className="h-3.5 w-3.5 animate-pulse" />
      </div>

      <div className="min-w-0 flex-1 space-y-1.5">
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-medium text-[var(--text-primary)]">
            {mode === 'transcribing'
              ? 'Transcribing speech...'
              : 'Understanding & running MCP tools...'}
          </span>
          <span className="flex items-center gap-1" aria-hidden="true">
            <span className="h-1.5 w-1.5 rounded-full bg-emerald-500 animate-bounce [animation-delay:-240ms]" />
            <span className="h-1.5 w-1.5 rounded-full bg-emerald-500 animate-bounce [animation-delay:-120ms]" />
            <span className="h-1.5 w-1.5 rounded-full bg-emerald-500 animate-bounce" />
          </span>
        </div>

        {/* Animated shimmer progress track */}
        <div className="h-1.5 w-full overflow-hidden rounded-full bg-black/[0.06] dark:bg-white/[0.08]">
          <div className="animate-transcribe-shimmer h-full w-full bg-gradient-to-r from-transparent via-emerald-500/80 to-transparent" />
        </div>
      </div>
    </div>
  );
}
