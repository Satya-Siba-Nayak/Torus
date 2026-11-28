'use client';

import React, { useState } from 'react';
import { ChevronDown, ChevronRight, Database, Terminal, X } from 'lucide-react';
import type { McpTraceEvent } from '@torus/shared';

interface GlassBoxDrawerProps {
  open: boolean;
  connected: boolean;
  traces: McpTraceEvent[];
  onClose: () => void;
}

const SERVER_DOTS: Record<string, string> = {
  inventory_mcp: 'bg-sky-400',
  billing_khata_mcp: 'bg-violet-400',
  restock_mcp: 'bg-emerald-400',
};

export function GlassBoxDrawer({ open, connected, traces, onClose }: GlassBoxDrawerProps) {
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});

  if (!open) return null;

  const toggle = (id: string) =>
    setExpanded((prev) => ({ ...prev, [id]: !(prev[id] ?? true) }));

  return (
    <div className="fixed inset-0 z-50 flex justify-end">
      <div className="fixed inset-0 bg-black/50 backdrop-blur-[1px]" onClick={onClose} />
      <aside className="relative z-10 flex h-full w-full max-w-[460px] flex-col border-l border-white/[0.08] bg-[#0D0D10] shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-white/[0.06] px-4 h-14">
          <div className="flex items-center gap-2.5">
            <Terminal className="h-4 w-4 text-zinc-400" strokeWidth={1.75} />
            <span className="text-[13px] font-semibold text-zinc-100">Glass Box MCP Trace</span>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-white/[0.08] bg-white/[0.03] px-2 py-0.5 font-mono text-[10px] text-zinc-400">
              <span
                className={`h-1.5 w-1.5 rounded-full ${
                  connected ? 'bg-emerald-400' : 'bg-zinc-600'
                }`}
              />
              {connected ? 'SSE LIVE' : 'IDLE'}
            </span>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-md p-1.5 text-zinc-400 hover:bg-white/[0.06] hover:text-zinc-100 cursor-pointer"
            aria-label="Close drawer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Stream List */}
        <div className="flex-1 overflow-y-auto divide-y divide-white/[0.06]">
          {traces.length === 0 ? (
            <div className="p-8 text-center text-xs text-zinc-500">
              No MCP invocations recorded yet. Execute a voice command, bill OCR, briefing, or
              restock order to inspect real Streamable HTTP calls &amp; SQLite diffs.
            </div>
          ) : (
            traces.map((tr) => {
              const isOpen = expanded[tr.id] ?? true;
              return (
                <div key={tr.id} className="bg-[#0D0D10]">
                  <button
                    type="button"
                    onClick={() => toggle(tr.id)}
                    className="flex w-full items-start justify-between gap-3 px-4 py-3 text-left hover:bg-white/[0.02] cursor-pointer"
                  >
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex items-center gap-2">
                        {isOpen ? (
                          <ChevronDown className="h-3.5 w-3.5 text-zinc-500 shrink-0" />
                        ) : (
                          <ChevronRight className="h-3.5 w-3.5 text-zinc-500 shrink-0" />
                        )}
                        <span
                          className={`h-1.5 w-1.5 rounded-full shrink-0 ${
                            SERVER_DOTS[tr.server] || 'bg-zinc-400'
                          }`}
                        />
                        <span className="font-mono text-[11px] text-zinc-400">{tr.server}</span>
                        <span className="text-zinc-600">/</span>
                        <span className="font-mono text-xs font-medium text-zinc-100 truncate">
                          {tr.tool}
                        </span>
                      </div>
                      <p className="pl-5 text-[11px] text-zinc-400 line-clamp-2">
                        {tr.resultSummary}
                      </p>
                    </div>
                    <div className="shrink-0 text-right font-mono tabular-nums">
                      <div
                        className={`text-xs ${
                          tr.status === 'error' ? 'text-rose-400' : 'text-zinc-200'
                        }`}
                      >
                        {tr.latencyMs}ms
                      </div>
                      <div className="text-[10px] text-zinc-600">{tr.transport}</div>
                    </div>
                  </button>

                  {isOpen && (
                    <div className="px-4 pb-3.5 pl-9 space-y-2.5 text-[11px]">
                      <div>
                        <div className="text-[10px] uppercase tracking-wider text-zinc-500 mb-1">
                          Arguments
                        </div>
                        <pre className="overflow-x-auto rounded-md border border-white/[0.06] bg-[#121216] p-2.5 font-mono text-[10px] text-zinc-300">
                          {JSON.stringify(tr.arguments, null, 2)}
                        </pre>
                      </div>

                      {tr.sqliteDiff.length > 0 && (
                        <div>
                          <div className="flex items-center gap-1.5 text-[10px] uppercase tracking-wider text-zinc-500 mb-1">
                            <Database className="h-3 w-3" />
                            SQLite Diff ({tr.sqliteDiff.length})
                          </div>
                          <div className="space-y-1.5">
                            {tr.sqliteDiff.map((d, i) => (
                              <div
                                key={i}
                                className="rounded-md border border-white/[0.06] bg-[#121216] p-2 font-mono text-[10px]"
                              >
                                <div className="flex justify-between text-zinc-300 mb-1">
                                  <span>
                                    <span className="text-amber-300">{d.action}</span> {d.table}
                                  </span>
                                  <span className="text-zinc-500">{d.rowKey}</span>
                                </div>
                                {d.before && (
                                  <div className="text-rose-400/90 break-all">
                                    - {JSON.stringify(d.before)}
                                  </div>
                                )}
                                {d.after && (
                                  <div className="text-emerald-400/90 break-all">
                                    + {JSON.stringify(d.after)}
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
    </div>
  );
}
