'use client';

import React, { useState } from 'react';
import {
  Activity,
  ChevronDown,
  ChevronRight,
  Database,
  Radio,
  Terminal,
  X,
} from 'lucide-react';
import type { McpTraceEvent } from '@torus/shared';

interface GlassBoxDrawerProps {
  open: boolean;
  connected: boolean;
  traces: McpTraceEvent[];
  onClose: () => void;
}

const SERVER_BADGES: Record<string, string> = {
  inventory_mcp: 'border-cyan-500/40 bg-cyan-500/15 text-cyan-300',
  billing_khata_mcp: 'border-violet-500/40 bg-violet-500/15 text-violet-300',
  restock_mcp: 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300',
};

export function GlassBoxDrawer({ open, connected, traces, onClose }: GlassBoxDrawerProps) {
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});

  if (!open) return null;

  const toggle = (id: string) =>
    setExpanded((prev) => ({ ...prev, [id]: !(prev[id] ?? true) }));

  return (
    <aside className="fixed inset-y-0 right-0 z-50 flex w-full max-w-lg flex-col border-l border-zinc-800 bg-[#0B0B0E]/95 backdrop-blur-xl shadow-2xl shadow-black/80">
      {/* Header */}
      <div className="flex items-center justify-between border-b border-zinc-800 px-4 py-3.5">
        <div className="flex items-center gap-2.5">
          <Terminal className="h-4 w-4 text-emerald-400" />
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-sm font-semibold text-zinc-100">Glass Box MCP Trace</h2>
              <span
                className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 font-mono text-[10px] ${
                  connected
                    ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/40'
                    : 'bg-zinc-800 text-zinc-400'
                }`}
              >
                <Radio className={`h-2.5 w-2.5 ${connected ? 'animate-pulse' : ''}`} />
                {connected ? 'LIVE SSE' : 'CONNECTING'}
              </span>
            </div>
            <p className="font-mono text-[10px] text-zinc-500">
              Real-time Streamable HTTP MCP calls, JSON args, SQLite diffs &amp; latency
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={onClose}
          className="rounded-lg border border-zinc-800 bg-zinc-900 p-1.5 text-zinc-400 hover:text-zinc-100 cursor-pointer"
          aria-label="Close MCP Trace Drawer"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {/* Trace Stream Body */}
      <div className="flex-1 overflow-y-auto p-3.5 space-y-3">
        {traces.length === 0 ? (
          <div className="rounded-xl border border-zinc-800/80 bg-zinc-950/60 p-6 text-center text-xs text-zinc-500">
            <Activity className="h-6 w-6 mx-auto mb-2 text-zinc-600" />
            Run any Hinglish voice command, OCR bill scan, Morning Briefing, or Restock generator to
            watch live decoupled MCP calls stream here over SSE.
          </div>
        ) : (
          traces.map((tr) => {
            const isOpen = expanded[tr.id] ?? true;
            return (
              <div
                key={tr.id}
                className="rounded-xl border border-zinc-800/90 bg-[#111114] overflow-hidden"
              >
                <button
                  type="button"
                  onClick={() => toggle(tr.id)}
                  className="flex w-full items-start justify-between gap-2 px-3 py-2.5 text-left hover:bg-zinc-900/60 cursor-pointer"
                >
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      {isOpen ? (
                        <ChevronDown className="h-3.5 w-3.5 text-zinc-500 shrink-0" />
                      ) : (
                        <ChevronRight className="h-3.5 w-3.5 text-zinc-500 shrink-0" />
                      )}
                      <span
                        className={`rounded-md border px-1.5 py-0.5 font-mono text-[10px] font-semibold ${
                          SERVER_BADGES[tr.server] || 'border-zinc-700 bg-zinc-800 text-zinc-300'
                        }`}
                      >
                        {tr.server}
                      </span>
                      <span className="font-mono text-xs font-semibold text-zinc-100">
                        {tr.tool}
                      </span>
                    </div>
                    <p className="text-[11px] text-zinc-400 pl-5 line-clamp-2">{tr.resultSummary}</p>
                  </div>

                  <div className="shrink-0 text-right font-mono tabular-nums">
                    <div
                      className={`text-xs font-bold ${
                        tr.status === 'error' ? 'text-rose-400' : 'text-emerald-400'
                      }`}
                    >
                      {tr.latencyMs} ms
                    </div>
                    <div className="text-[9px] text-zinc-500">{tr.transport}</div>
                  </div>
                </button>

                {isOpen && (
                  <div className="border-t border-zinc-800/80 bg-zinc-950/70 px-3 py-2.5 space-y-2.5 text-[11px]">
                    <div>
                      <div className="font-mono text-[10px] uppercase tracking-wider text-zinc-500 mb-1">
                        JSON Arguments
                      </div>
                      <pre className="overflow-x-auto rounded-lg border border-zinc-800/80 bg-[#09090B] p-2 font-mono text-[10px] text-zinc-300">
                        {JSON.stringify(tr.arguments, null, 2)}
                      </pre>
                    </div>

                    {tr.sqliteDiff.length > 0 && (
                      <div>
                        <div className="flex items-center gap-1 font-mono text-[10px] uppercase tracking-wider text-amber-400 mb-1">
                          <Database className="h-3 w-3" />
                          SQLite Diff ({tr.sqliteDiff.length} mutation
                          {tr.sqliteDiff.length > 1 ? 's' : ''})
                        </div>
                        <div className="space-y-1.5">
                          {tr.sqliteDiff.map((diff, di) => (
                            <div
                              key={di}
                              className="rounded-lg border border-zinc-800 bg-[#09090B] p-2 font-mono text-[10px]"
                            >
                              <div className="flex items-center justify-between text-zinc-300 mb-1">
                                <span>
                                  <strong className="text-amber-300">{diff.action}</strong>{' '}
                                  {diff.table}
                                </span>
                                <span className="text-zinc-500">{diff.rowKey}</span>
                              </div>
                              {diff.before && (
                                <div className="text-rose-400/90 break-all">
                                  - {JSON.stringify(diff.before)}
                                </div>
                              )}
                              {diff.after && (
                                <div className="text-emerald-400/90 break-all">
                                  + {JSON.stringify(diff.after)}
                                </div>
                              )}
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>
    </aside>
  );
}
