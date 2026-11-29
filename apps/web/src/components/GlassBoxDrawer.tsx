'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import {
  Activity,
  AlertCircle,
  ArrowDown,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Copy,
  Cpu,
  Database,
  ExternalLink,
  Loader2,
  Network,
  Play,
  RefreshCw,
  Server,
  Terminal,
  X,
} from 'lucide-react';
import type { McpServerName, McpTraceEvent, SystemTopologySnapshot } from '@torus/shared';
import { useShop } from '@/components/ShopProvider';
import { fetchSystemTopology, pingMcpServer } from '@/lib/api';
import {
  loadMcpUiLang,
  translateWorkspace,
  MCP_TRACE_TRANSLATIONS,
  MCP_UI_LANG_EVENT,
  MCP_UI_LANG_OPTIONS,
  saveMcpUiLang,
  type McpUiLang,
} from '@/lib/mcp-trace-i18n';

interface GlassBoxDrawerProps {
  open: boolean;
  connected: boolean;
  traces: McpTraceEvent[];
  onClose: () => void;
}

type DrawerTab = 'trace' | 'topology';

const SERVER_ACCENTS: Record<
  McpServerName,
  { dot: string; badge: string; border: string; toolChip: string }
> = {
  inventory_mcp: {
    dot: 'bg-sky-500 dark:bg-sky-400',
    badge:
      'border-sky-500/30 bg-sky-500/10 text-sky-700 dark:text-sky-300',
    border: 'border-sky-500/25',
    toolChip:
      'border-sky-500/25 bg-sky-500/[0.07] text-sky-800 dark:text-sky-300',
  },
  billing_khata_mcp: {
    dot: 'bg-violet-500 dark:bg-violet-400',
    badge:
      'border-violet-500/30 bg-violet-500/10 text-violet-700 dark:text-violet-300',
    border: 'border-violet-500/25',
    toolChip:
      'border-violet-500/25 bg-violet-500/[0.07] text-violet-800 dark:text-violet-300',
  },
  restock_mcp: {
    dot: 'bg-emerald-500 dark:bg-emerald-400',
    badge:
      'border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300',
    border: 'border-emerald-500/25',
    toolChip:
      'border-emerald-500/25 bg-emerald-500/[0.07] text-emerald-800 dark:text-emerald-300',
  },
};

const ALL_SERVERS: McpServerName[] = [
  'inventory_mcp',
  'billing_khata_mcp',
  'restock_mcp',
];

function formatTraceTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleTimeString([], {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
}

export function GlassBoxDrawer({
  open,
  connected,
  traces,
  onClose,
}: GlassBoxDrawerProps) {
  const { showToast } = useShop();
  const [activeTab, setActiveTab] = useState<DrawerTab>('trace');
  const [lang, setLang] = useState<McpUiLang>('en');
  const [serverFilter, setServerFilter] = useState<McpServerName | 'all'>('all');
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});
  const [copiedId, setCopiedId] = useState<string | null>(null);

  // Topology state
  const [topology, setTopology] = useState<SystemTopologySnapshot | null>(null);
  const [topologyLoading, setTopologyLoading] = useState(false);
  const [topologyError, setTopologyError] = useState<string | null>(null);
  const [pingingServer, setPingingServer] = useState<McpServerName | null>(null);

  const t = MCP_TRACE_TRANSLATIONS[lang];

  // Hydrate & sync UI language
  useEffect(() => {
    const syncLang = () => setLang(loadMcpUiLang());
    syncLang();
    window.addEventListener(MCP_UI_LANG_EVENT, syncLang);
    window.addEventListener('storage', syncLang);
    return () => {
      window.removeEventListener(MCP_UI_LANG_EVENT, syncLang);
      window.removeEventListener('storage', syncLang);
    };
  }, []);

  const handleSelectLang = (next: McpUiLang) => {
    setLang(next);
    saveMcpUiLang(next);
  };

  // Escape key closes drawer
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  const loadTopology = useCallback(async () => {
    setTopologyLoading(true);
    setTopologyError(null);
    try {
      const snap = await fetchSystemTopology();
      setTopology(snap);
    } catch (err) {
      setTopologyError(
        err instanceof Error ? err.message : 'Failed to load MCP topology'
      );
    } finally {
      setTopologyLoading(false);
    }
  }, []);

  // Load topology when drawer opens
  useEffect(() => {
    if (open) {
      void loadTopology();
    }
  }, [open, loadTopology]);

  const filteredTraces = useMemo(() => {
    if (serverFilter === 'all') return traces;
    return traces.filter((tr) => tr.server === serverFilter);
  }, [traces, serverFilter]);

  const traceStats = useMemo(() => {
    const count = filteredTraces.length;
    const errors = filteredTraces.filter((tr) => tr.status === 'error').length;
    const avgLatency =
      count > 0
        ? Math.round(
            filteredTraces.reduce((sum, tr) => sum + tr.latencyMs, 0) / count
          )
        : 0;
    return { count, errors, avgLatency };
  }, [filteredTraces]);

  const serverCounts = useMemo(() => {
    const counts: Record<McpServerName, number> = {
      inventory_mcp: 0,
      billing_khata_mcp: 0,
      restock_mcp: 0,
    };
    for (const tr of traces) {
      if (tr.server in counts) {
        counts[tr.server] += 1;
      }
    }
    return counts;
  }, [traces]);

  const onlineServerCount = useMemo(() => {
    if (!topology) return 0;
    return topology.mcpServers.filter((s) => s.status === 'online').length;
  }, [topology]);

  const allExpanded = useMemo(() => {
    if (filteredTraces.length === 0) return false;
    return filteredTraces.every((tr, idx) => expanded[tr.id] ?? idx === 0);
  }, [filteredTraces, expanded]);

  const toggleTrace = (id: string, defaultOpen: boolean) => {
    setExpanded((prev) => ({
      ...prev,
      [id]: !(prev[id] ?? defaultOpen),
    }));
  };

  const handleToggleAll = () => {
    const nextVal = !allExpanded;
    const nextState: Record<string, boolean> = {};
    for (const tr of filteredTraces) {
      nextState[tr.id] = nextVal;
    }
    setExpanded((prev) => ({ ...prev, ...nextState }));
  };

  const handleCopyArgs = async (id: string, args: Record<string, unknown>) => {
    try {
      await navigator.clipboard.writeText(JSON.stringify(args, null, 2));
      setCopiedId(id);
      setTimeout(() => {
        setCopiedId((cur) => (cur === id ? null : cur));
      }, 1400);
    } catch {
      // ignore clipboard restrictions
    }
  };

  const handlePingServer = async (server: McpServerName) => {
    setPingingServer(server);
    try {
      const res = await pingMcpServer(server);
      showToast(`${res.server}.${res.tool} OK (${res.latencyMs}ms)`);
      await loadTopology();
    } catch (err) {
      showToast(err instanceof Error ? err.message : `Failed pinging ${server}`);
    } finally {
      setPingingServer(null);
    }
  };

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end"
      role="dialog"
      aria-modal="true"
      aria-label={t.windowTitle}
    >
      <div
        className="fixed inset-0 bg-black/50 backdrop-blur-[1px]"
        onClick={onClose}
      />

      <aside className="relative z-10 flex h-full w-full sm:max-w-[540px] flex-col border-l border-[var(--border-hairline)] bg-[var(--bg-elevated)] shadow-2xl">
        {/* Top Header */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-hairline)] px-4 py-3">
          <div className="flex items-center gap-2 min-w-0">
            <Terminal
              className="h-4 w-4 shrink-0 text-[var(--text-secondary)]"
              strokeWidth={1.75}
            />
            <span className="text-[13px] font-semibold text-[var(--text-primary)] truncate">
              {t.windowTitle}
            </span>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2 py-0.5 font-mono text-[10px] text-[var(--text-secondary)] shrink-0">
              <span
                className={`h-1.5 w-1.5 rounded-full ${
                  connected ? 'bg-emerald-500' : 'bg-zinc-400 dark:bg-zinc-500'
                }`}
              />
              {connected ? t.liveBadge : t.idleBadge}
            </span>
          </div>

          <div className="flex items-center gap-1.5">
            {/* Language Switcher: English / Hindi / Marathi */}
            <div
              className="inline-flex items-center rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-0.5"
              role="group"
              aria-label="Language"
            >
              {MCP_UI_LANG_OPTIONS.map((opt) => (
                <button
                  key={opt.code}
                  type="button"
                  onClick={() => handleSelectLang(opt.code)}
                  title={opt.nativeLabel}
                  aria-pressed={lang === opt.code}
                  className={`rounded-md px-1.5 py-0.5 text-[10px] font-medium transition-colors cursor-pointer ${
                    lang === opt.code
                      ? 'bg-[var(--accent-solid)] text-[var(--accent-contrast)]'
                      : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  {opt.shortLabel}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={onClose}
              className="rounded-lg p-1.5 text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] transition-colors cursor-pointer"
              aria-label={t.closeWindow}
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* View Switcher Tabs: MCP Trace vs MCP Topology */}
        <div
          className="grid grid-cols-2 gap-1 border-b border-[var(--border-hairline)] bg-[var(--bg-surface)] px-4 py-2"
          role="tablist"
          aria-label={t.windowTitle}
        >
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'trace'}
            onClick={() => setActiveTab('trace')}
            className={`flex items-center justify-center gap-2 rounded-lg px-3 py-1.5 text-xs font-medium transition-all cursor-pointer ${
              activeTab === 'trace'
                ? 'bg-[var(--accent-solid)] text-[var(--accent-contrast)] shadow-xs'
                : 'text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]'
            }`}
          >
            <Activity className="h-3.5 w-3.5 shrink-0" />
            <span className="truncate">{t.tabTrace}</span>
            <span
              className={`rounded-full px-1.5 py-0.2 font-mono text-[10px] tabular-nums ${
                activeTab === 'trace'
                  ? 'bg-white/20 text-[var(--accent-contrast)] dark:bg-black/20'
                  : 'bg-[var(--bg-elevated)] text-[var(--text-muted)]'
              }`}
            >
              {traces.length}
            </span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'topology'}
            onClick={() => setActiveTab('topology')}
            className={`flex items-center justify-center gap-2 rounded-lg px-3 py-1.5 text-xs font-medium transition-all cursor-pointer ${
              activeTab === 'topology'
                ? 'bg-[var(--accent-solid)] text-[var(--accent-contrast)] shadow-xs'
                : 'text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]'
            }`}
          >
            <Network className="h-3.5 w-3.5 shrink-0" />
            <span className="truncate">{t.tabTopology}</span>
            {topology && (
              <span
                className={`rounded-full px-1.5 py-0.2 font-mono text-[10px] tabular-nums ${
                  activeTab === 'topology'
                    ? 'bg-white/20 text-[var(--accent-contrast)] dark:bg-black/20'
                    : 'bg-[var(--bg-elevated)] text-[var(--text-muted)]'
                }`}
              >
                {onlineServerCount}/{topology.mcpServers.length}
              </span>
            )}
          </button>
        </div>

        {/* ============================================================
            TAB 1: MCP TRACE VIEW
            ============================================================ */}
        {activeTab === 'trace' && (
          <div className="flex flex-1 flex-col min-h-0">
            {/* Filter & Summary Bar */}
            {traces.length > 0 && (
              <div className="border-b border-[var(--border-hairline)] bg-[var(--bg-surface)]/70 px-4 py-2.5 space-y-2">
                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setServerFilter('all')}
                    className={`rounded-full border px-2.5 py-0.5 text-[11px] font-medium transition-colors cursor-pointer ${
                      serverFilter === 'all'
                        ? 'border-[var(--border-strong)] bg-[var(--accent-solid)] text-[var(--accent-contrast)]'
                        : 'border-[var(--border-hairline)] bg-[var(--bg-elevated)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    {t.allServers} ({traces.length})
                  </button>
                  {ALL_SERVERS.map((srv) => {
                    const active = serverFilter === srv;
                    const accent = SERVER_ACCENTS[srv];
                    return (
                      <button
                        key={srv}
                        type="button"
                        onClick={() => setServerFilter(active ? 'all' : srv)}
                        className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-medium transition-colors cursor-pointer ${
                          active
                            ? accent.badge
                            : 'border-[var(--border-hairline)] bg-[var(--bg-elevated)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                        }`}
                      >
                        <span className={`h-1.5 w-1.5 rounded-full ${accent.dot}`} />
                        <span>{t.serverShort[srv]}</span>
                        <span className="font-mono text-[10px] opacity-80 tabular-nums">
                          {serverCounts[srv]}
                        </span>
                      </button>
                    );
                  })}
                </div>

                <div className="flex items-center justify-between gap-2 text-[11px] text-[var(--text-muted)]">
                  <div className="flex items-center gap-3 font-mono tabular-nums">
                    <span>
                      {t.totalCalls}:{' '}
                      <strong className="text-[var(--text-primary)]">
                        {traceStats.count}
                      </strong>
                    </span>
                    <span>
                      {t.avgLatency}:{' '}
                      <strong className="text-[var(--text-primary)]">
                        {traceStats.avgLatency}ms
                      </strong>
                    </span>
                    {traceStats.errors > 0 && (
                      <span className="text-rose-700 dark:text-rose-400">
                        {t.errorsLabel}: <strong>{traceStats.errors}</strong>
                      </span>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={handleToggleAll}
                    className="text-[11px] font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors cursor-pointer"
                  >
                    {allExpanded ? t.collapseAll : t.expandAll}
                  </button>
                </div>
              </div>
            )}

            {/* Trace List / Empty State */}
            <div className="flex-1 overflow-y-auto">
              {traces.length === 0 ? (
                <div className="flex flex-col items-center justify-center px-6 py-12 text-center">
                  <div className="mb-3 flex h-11 w-11 items-center justify-center rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--text-muted)]">
                    <Terminal className="h-5 w-5" />
                  </div>
                  <h3 className="text-sm font-semibold text-[var(--text-primary)]">
                    {t.emptyTraceTitle}
                  </h3>
                  <p className="mt-1.5 max-w-xs text-xs leading-relaxed text-[var(--text-muted)]">
                    {t.emptyTraceBody}
                  </p>
                  <div className="mt-5 flex flex-wrap items-center justify-center gap-2">
                    <button
                      type="button"
                      disabled={pingingServer !== null}
                      onClick={() => void handlePingServer('inventory_mcp')}
                      className="torus-btn-primary inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold cursor-pointer disabled:opacity-50"
                    >
                      {pingingServer === 'inventory_mcp' ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <Play className="h-3.5 w-3.5" />
                      )}
                      {t.pingDemoCta}
                    </button>
                    <button
                      type="button"
                      onClick={() => setActiveTab('topology')}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3.5 py-2 text-xs font-medium text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] transition-colors cursor-pointer"
                    >
                      <Network className="h-3.5 w-3.5" />
                      {t.viewTopologyCta}
                    </button>
                  </div>
                </div>
              ) : filteredTraces.length === 0 ? (
                <div className="flex flex-col items-center justify-center px-6 py-12 text-center">
                  <h3 className="text-sm font-semibold text-[var(--text-primary)]">
                    {t.emptyFilterTitle}
                  </h3>
                  <p className="mt-1 max-w-xs text-xs text-[var(--text-muted)]">
                    {t.emptyFilterBody}
                  </p>
                  <button
                    type="button"
                    onClick={() => setServerFilter('all')}
                    className="mt-4 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3 py-1.5 text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--bg-hover)] cursor-pointer"
                  >
                    {t.clearFilter}
                  </button>
                </div>
              ) : (
                <div className="divide-y divide-[var(--border-hairline)]">
                  {filteredTraces.map((tr, idx) => {
                    const defaultOpen = idx === 0;
                    const isOpen = expanded[tr.id] ?? defaultOpen;
                    const accent = SERVER_ACCENTS[tr.server];
                    const hasArgs =
                      tr.arguments && Object.keys(tr.arguments).length > 0;
                    const timeLabel = formatTraceTime(tr.timestamp);

                    return (
                      <div key={tr.id} className="bg-[var(--bg-elevated)]">
                        <button
                          type="button"
                          onClick={() => toggleTrace(tr.id, defaultOpen)}
                          className="flex w-full items-start justify-between gap-3 px-4 py-3 text-left hover:bg-[var(--bg-hover)] transition-colors cursor-pointer"
                        >
                          <div className="min-w-0 flex-1 space-y-1">
                            <div className="flex flex-wrap items-center gap-1.5">
                              {isOpen ? (
                                <ChevronDown className="h-3.5 w-3.5 text-[var(--text-muted)] shrink-0" />
                              ) : (
                                <ChevronRight className="h-3.5 w-3.5 text-[var(--text-muted)] shrink-0" />
                              )}
                              <span
                                className={`h-2 w-2 rounded-full shrink-0 ${
                                  accent?.dot || 'bg-zinc-400'
                                }`}
                              />
                              <span className="font-mono text-[11px] text-[var(--text-secondary)]">
                                {tr.server}
                              </span>
                              <span className="text-[var(--text-muted)]">/</span>
                              <span className="font-mono text-xs font-semibold text-[var(--text-primary)] truncate">
                                {tr.tool}
                              </span>
                            </div>
                            <p className="pl-5 text-[11px] leading-snug text-[var(--text-secondary)] line-clamp-2">
                              {tr.resultSummary}
                            </p>
                          </div>

                          <div className="shrink-0 text-right space-y-1">
                            <div className="flex items-center justify-end gap-1.5">
                              <span
                                className={`inline-flex items-center gap-1 rounded-full border px-1.5 py-0.5 font-mono text-[9px] font-semibold ${
                                  tr.status === 'error'
                                    ? 'border-rose-500/35 bg-rose-500/10 text-rose-700 dark:text-rose-300'
                                    : 'border-emerald-500/35 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
                                }`}
                              >
                                {tr.status === 'error' ? (
                                  <AlertCircle className="h-2.5 w-2.5" />
                                ) : (
                                  <CheckCircle2 className="h-2.5 w-2.5" />
                                )}
                                {tr.status === 'error' ? t.statusError : t.statusOk}
                              </span>
                              <span className="font-mono text-[11px] font-medium text-[var(--text-primary)] tabular-nums">
                                {tr.latencyMs}ms
                              </span>
                            </div>
                            <div className="font-mono text-[10px] text-[var(--text-muted)] tabular-nums">
                              {timeLabel ? `${timeLabel} · ` : ''}
                              {tr.transport}
                            </div>
                          </div>
                        </button>

                        {isOpen && (
                          <div className="px-4 pb-4 pl-7 sm:pl-9 space-y-3 text-[11px]">
                            {/* Request Block */}
                            <div className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-3 space-y-2">
                              <div className="flex flex-wrap items-center justify-between gap-2">
                                <span className="text-[10px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                                  {t.requestSection} · {t.argumentsLabel}
                                </span>
                                {hasArgs && (
                                  <button
                                    type="button"
                                    onClick={() => void handleCopyArgs(tr.id, tr.arguments)}
                                    className="inline-flex items-center gap-1 rounded-md border border-[var(--border-hairline)] bg-[var(--bg-elevated)] px-2 py-0.5 text-[10px] font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
                                  >
                                    {copiedId === tr.id ? (
                                      <Check className="h-3 w-3 text-emerald-600 dark:text-emerald-400" />
                                    ) : (
                                      <Copy className="h-3 w-3" />
                                    )}
                                    {copiedId === tr.id ? t.copiedJson : t.copyJson}
                                  </button>
                                )}
                              </div>

                              <div className="flex flex-wrap gap-x-3 gap-y-1 font-mono text-[10px] text-[var(--text-muted)]">
                                <span>
                                  {t.traceIdLabel}:{' '}
                                  <span className="text-[var(--text-secondary)]">
                                    {tr.traceId}
                                  </span>
                                </span>
                                <span>
                                  {t.modeLabel}:{' '}
                                  <span className="text-[var(--text-secondary)]">
                                    {tr.mode}
                                  </span>
                                </span>
                              </div>

                              {hasArgs ? (
                                <pre className="overflow-x-auto rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-input)] p-2.5 font-mono text-[10px] leading-relaxed text-[var(--text-secondary)]">
                                  {JSON.stringify(tr.arguments, null, 2)}
                                </pre>
                              ) : (
                                <div className="rounded-lg border border-dashed border-[var(--border-hairline)] bg-[var(--bg-input)] px-2.5 py-1.5 font-mono text-[10px] text-[var(--text-muted)]">
                                  {'{}'} — {t.noArguments}
                                </div>
                              )}
                            </div>

                            {/* Response / Outcome Block */}
                            <div className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-3 space-y-1.5">
                              <div className="flex items-center justify-between gap-2">
                                <span className="text-[10px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                                  {t.responseSection} · {t.outcomeLabel}
                                </span>
                                <span className="font-mono text-[10px] text-[var(--text-muted)] tabular-nums">
                                  {tr.latencyMs}ms · {tr.transport}
                                </span>
                              </div>
                              <p className="text-xs leading-relaxed text-[var(--text-primary)]">
                                {tr.resultSummary}
                              </p>
                            </div>

                            {/* Database Diff Block */}
                            {tr.sqliteDiff.length > 0 && (
                              <div className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-3 space-y-2">
                                <div className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                                  <Database className="h-3 w-3" />
                                  {t.dbDiffLabel} ({tr.sqliteDiff.length})
                                </div>
                                <div className="space-y-1.5">
                                  {tr.sqliteDiff.map((d, i) => (
                                    <div
                                      key={i}
                                      className="rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-input)] p-2 font-mono text-[10px] space-y-1"
                                    >
                                      <div className="flex items-center justify-between gap-2 text-[var(--text-secondary)]">
                                        <span>
                                          <span className="font-semibold text-amber-700 dark:text-amber-300">
                                            {d.action}
                                          </span>{' '}
                                          {d.table}
                                        </span>
                                        <span className="text-[var(--text-muted)] truncate">
                                          {d.rowKey}
                                        </span>
                                      </div>
                                      {d.before && (
                                        <div className="text-rose-700 dark:text-rose-400 break-all">
                                          - {JSON.stringify(d.before)}
                                        </div>
                                      )}
                                      {d.after && (
                                        <div className="text-emerald-700 dark:text-emerald-400 break-all">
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
                  })}
                </div>
              )}
            </div>
          </div>
        )}

        {/* ============================================================
            TAB 2: MCP TOPOLOGY VIEW
            ============================================================ */}
        {activeTab === 'topology' && (
          <div className="flex-1 overflow-y-auto px-4 py-4 space-y-4">
            {/* Topology Sub-header */}
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-xs text-[var(--text-secondary)]">
                {t.topologySubtitle}
              </p>
              <div className="flex items-center gap-1.5">
                <Link
                  href="/settings/mcp-topology"
                  onClick={onClose}
                  className="inline-flex items-center gap-1 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2.5 py-1 text-[11px] font-medium text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] transition-colors"
                >
                  <ExternalLink className="h-3 w-3" />
                  {t.openFullTopology}
                </Link>
                <button
                  type="button"
                  disabled={topologyLoading}
                  onClick={() => void loadTopology()}
                  className="inline-flex items-center gap-1 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] px-2.5 py-1 text-[11px] font-medium text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-colors cursor-pointer disabled:opacity-50"
                >
                  {topologyLoading ? (
                    <Loader2 className="h-3 w-3 animate-spin" />
                  ) : (
                    <RefreshCw className="h-3 w-3" />
                  )}
                  {t.refreshTopology}
                </button>
              </div>
            </div>

            {topologyLoading && !topology ? (
              <div className="flex flex-col items-center justify-center rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-6 py-12 text-center">
                <Loader2 className="h-5 w-5 animate-spin text-[var(--text-muted)]" />
                <p className="mt-2.5 text-xs text-[var(--text-muted)]">
                  {t.loadingTopology}
                </p>
              </div>
            ) : topologyError && !topology ? (
              <div className="rounded-2xl border border-rose-500/30 bg-rose-500/[0.06] p-5 text-center space-y-2.5">
                <AlertCircle className="mx-auto h-5 w-5 text-rose-600 dark:text-rose-400" />
                <div className="text-xs font-semibold text-[var(--text-primary)]">
                  {t.topologyErrorTitle}
                </div>
                <p className="text-[11px] text-[var(--text-secondary)]">
                  {topologyError}
                </p>
                <button
                  type="button"
                  onClick={() => void loadTopology()}
                  className="torus-btn-primary inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold cursor-pointer"
                >
                  <RefreshCw className="h-3 w-3" />
                  {t.retryLabel}
                </button>
              </div>
            ) : topology ? (
              <div className="space-y-3">
                {/* Layer 1: API Orchestrator Node */}
                <div className="rounded-2xl border border-[var(--border-strong)] bg-[var(--bg-surface)] p-3.5 space-y-2.5">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-[var(--border-strong)] bg-[var(--bg-input)] text-[var(--text-primary)]">
                        <Cpu className="h-4 w-4" />
                      </div>
                      <div className="min-w-0">
                        <div className="text-[10px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                          {t.layerOrchestrator}
                        </div>
                        <div className="text-xs font-semibold text-[var(--text-primary)] truncate">
                          {t.orchestratorTitle}
                        </div>
                      </div>
                    </div>
                    <span className="inline-flex items-center gap-1 rounded-full border border-emerald-500/35 bg-emerald-500/10 px-2 py-0.5 font-mono text-[10px] font-medium text-emerald-700 dark:text-emerald-300 shrink-0">
                      <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                      {t.statusOnline}
                    </span>
                  </div>

                  <div className="grid grid-cols-2 gap-2 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-input)] p-2.5 text-[10px]">
                    <div className="min-w-0">
                      <div className="text-[var(--text-muted)]">{t.runtimeLabel}</div>
                      <div className="font-mono font-medium text-[var(--text-primary)] truncate">
                        {topology.runtime}
                      </div>
                    </div>
                    <div className="min-w-0">
                      <div className="text-[var(--text-muted)]">{t.aiProviderLabel}</div>
                      <div className="font-mono font-medium text-[var(--text-primary)] truncate">
                        {topology.orchestrator.llmProvider}
                      </div>
                    </div>
                    <div className="min-w-0">
                      <div className="text-[var(--text-muted)]">{t.sseLabel}</div>
                      <div
                        className={`font-mono font-medium ${
                          connected
                            ? 'text-emerald-700 dark:text-emerald-400'
                            : 'text-[var(--text-secondary)]'
                        }`}
                      >
                        {connected ? t.sseConnected : t.sseIdle}
                      </div>
                    </div>
                    <div className="min-w-0">
                      <div className="text-[var(--text-muted)]">{t.totalCalls}</div>
                      <div className="font-mono font-medium text-[var(--text-primary)] tabular-nums">
                        {traces.length} {t.tracesRecorded}
                      </div>
                    </div>
                  </div>
                </div>

                {/* Flow Connector */}
                <div className="flex items-center justify-center gap-2 py-0.5 text-[10px] font-mono text-[var(--text-muted)]">
                  <ArrowDown className="h-3.5 w-3.5" />
                  <span>{t.transportFlowLabel}</span>
                  <ArrowDown className="h-3.5 w-3.5" />
                </div>

                {/* Layer 2: Connected MCP Server Nodes */}
                <div className="space-y-2.5">
                  <div className="text-[10px] font-semibold uppercase tracking-wider text-[var(--text-muted)] px-0.5">
                    {t.layerServers} ({topology.mcpServers.length})
                  </div>

                  {topology.mcpServers.map((node) => {
                    const accent = SERVER_ACCENTS[node.server];
                    const serverTraces = traces.filter(
                      (tr) => tr.server === node.server
                    );
                    const avgMs =
                      serverTraces.length > 0
                        ? Math.round(
                            serverTraces.reduce((s, x) => s + x.latencyMs, 0) /
                              serverTraces.length
                          )
                        : node.latencyMs;

                    return (
                      <div
                        key={node.server}
                        className={`rounded-2xl border bg-[var(--bg-surface)] p-3.5 space-y-3 ${accent.border}`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="flex items-center gap-2 min-w-0">
                            <span
                              className={`h-2.5 w-2.5 rounded-full shrink-0 ${accent.dot}`}
                            />
                            <Server className="h-3.5 w-3.5 text-[var(--text-secondary)] shrink-0" />
                            <div className="min-w-0">
                              <div className="text-xs font-semibold text-[var(--text-primary)] truncate">
                                {t.serverNames[node.server] || node.label}
                              </div>
                              <div className="font-mono text-[10px] text-[var(--text-muted)] truncate">
                                {node.server}
                              </div>
                            </div>
                          </div>

                          <span
                            className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 font-mono text-[10px] shrink-0 tabular-nums ${
                              node.status === 'online'
                                ? 'border-emerald-500/35 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
                                : 'border-rose-500/35 bg-rose-500/10 text-rose-700 dark:text-rose-300'
                            }`}
                          >
                            <span
                              className={`h-1.5 w-1.5 rounded-full ${
                                node.status === 'online'
                                  ? 'bg-emerald-500'
                                  : 'bg-rose-500'
                              }`}
                            />
                            {node.status === 'online'
                              ? t.statusOnline
                              : t.statusOffline}{' '}
                            · {avgMs}ms
                          </span>
                        </div>

                        {/* Endpoint & Transport metadata */}
                        <div className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-input)] px-2.5 py-2 font-mono text-[10px] text-[var(--text-secondary)] space-y-0.5">
                          <div className="truncate">
                            <span className="text-[var(--text-muted)]">
                              {t.endpointLabel}:
                            </span>{' '}
                            {node.endpoint}
                          </div>
                          <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5">
                            <span>
                              <span className="text-[var(--text-muted)]">
                                {t.transportLabel}:
                              </span>{' '}
                              <span className="text-[var(--text-primary)]">
                                {node.transport}
                              </span>
                            </span>
                            <span>
                              <span className="text-[var(--text-muted)]">
                                {t.callsLabel}:
                              </span>{' '}
                              <span className="text-[var(--text-primary)] tabular-nums">
                                {serverTraces.length}
                              </span>
                            </span>
                          </div>
                        </div>

                        {/* Connected Modules */}
                        {node.connectedWorkspaces.length > 0 && (
                          <div>
                            <div className="text-[10px] font-medium text-[var(--text-muted)] mb-1">
                              {t.workspacesLabel}
                            </div>
                            <div className="flex flex-wrap gap-1">
                              {node.connectedWorkspaces.map((ws) => (
                                <span
                                  key={ws}
                                  className="rounded-md border border-[var(--border-hairline)] bg-[var(--bg-elevated)] px-1.5 py-0.5 text-[10px] text-[var(--text-secondary)]"
                                >
                                  {translateWorkspace(lang, ws)}
                                </span>
                              ))}
                            </div>
                          </div>
                        )}

                        {/* Registered Tools */}
                        <div>
                          <div className="text-[10px] font-medium text-[var(--text-muted)] mb-1">
                            {t.toolsLabel} ({node.tools.length})
                          </div>
                          <div className="flex flex-wrap gap-1">
                            {node.tools.map((tool) => (
                              <span
                                key={tool}
                                className={`rounded-md border px-1.5 py-0.5 font-mono text-[10px] ${accent.toolChip}`}
                              >
                                {tool}
                              </span>
                            ))}
                          </div>
                        </div>

                        {/* Actions */}
                        <div className="flex items-center justify-between gap-2 pt-2 border-t border-[var(--border-hairline)]">
                          <button
                            type="button"
                            onClick={() => {
                              setServerFilter(node.server);
                              setActiveTab('trace');
                            }}
                            className="inline-flex items-center gap-1 text-[11px] font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors cursor-pointer"
                          >
                            <Activity className="h-3 w-3" />
                            {t.filterTraces} ({serverTraces.length})
                          </button>

                          <button
                            type="button"
                            disabled={pingingServer === node.server}
                            onClick={() => void handlePingServer(node.server)}
                            className="inline-flex items-center gap-1 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-elevated)] px-2.5 py-1 text-[11px] font-medium text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-colors cursor-pointer disabled:opacity-50"
                          >
                            {pingingServer === node.server ? (
                              <Loader2 className="h-3 w-3 animate-spin" />
                            ) : (
                              <Play className="h-3 w-3" />
                            )}
                            {pingingServer === node.server
                              ? t.pingingServer
                              : t.pingServer}
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>

                {/* Flow Connector to DB */}
                <div className="flex items-center justify-center py-0.5 text-[var(--text-muted)]">
                  <ArrowDown className="h-3.5 w-3.5" />
                </div>

                {/* Layer 3: Shared Database */}
                <div className="rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-3.5 space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <Database className="h-4 w-4 text-[var(--text-secondary)]" />
                      <div>
                        <div className="text-[10px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                          {t.layerDatabase}
                        </div>
                        <div className="text-xs font-semibold text-[var(--text-primary)]">
                          {t.sharedDatabase} ({topology.database.dialect.toUpperCase()})
                        </div>
                      </div>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5">
                    {Object.entries(topology.database.tables).map(([tbl, cnt]) => (
                      <div
                        key={tbl}
                        className="rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-input)] px-2.5 py-1.5"
                      >
                        <div className="font-mono text-[10px] text-[var(--text-muted)] truncate">
                          {tbl}
                        </div>
                        <div className="font-mono text-xs font-semibold text-[var(--text-primary)] tabular-nums">
                          {cnt}{' '}
                          <span className="text-[9px] font-normal text-[var(--text-muted)]">
                            {t.rowsUnit}
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            ) : null}
          </div>
        )}
      </aside>
    </div>
  );
}
