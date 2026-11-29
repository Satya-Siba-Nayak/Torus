'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Activity,
  ArrowDown,
  Check,
  Code2,
  Copy,
  Cpu,
  Database,
  ExternalLink,
  Loader2,
  Play,
  RefreshCw,
  Server,
  Terminal,
  Wrench,
} from 'lucide-react';
import type { McpServerName, SystemTopologySnapshot } from '@torus/shared';
import { useShop } from '@/components/ShopProvider';
import { fetchSystemTopology, invokeMcpTool, pingMcpServer } from '@/lib/api';

const WORKSPACE_CONTAINERS = [
  {
    name: 'Inventory ERP',
    href: '/inventory',
    tableKey: 'skus',
    unit: 'products',
    mcps: ['inventory_mcp'] as McpServerName[],
  },
  {
    name: 'CRM & Pipeline',
    href: '/crm',
    tableKey: 'khata_customers',
    unit: 'customers',
    mcps: ['billing_khata_mcp'] as McpServerName[],
  },
  {
    name: 'Sales Orders',
    href: '/sales',
    tableKey: 'sales_orders',
    unit: 'orders',
    mcps: ['inventory_mcp', 'billing_khata_mcp'] as McpServerName[],
  },
  {
    name: 'Invoicing',
    href: '/invoicing',
    tableKey: 'invoices',
    unit: 'invoices',
    mcps: ['billing_khata_mcp'] as McpServerName[],
  },
  {
    name: 'Bill Scanner',
    href: '/bills',
    tableKey: 'inventory_batches',
    unit: 'batches',
    mcps: ['inventory_mcp'] as McpServerName[],
  },
  {
    name: 'Suppliers & PO',
    href: '/restock',
    tableKey: 'suppliers',
    unit: 'suppliers',
    mcps: ['restock_mcp'] as McpServerName[],
  },
];

const MCP_ACCENTS: Record<McpServerName, { dot: string; tag: string; border: string }> = {
  inventory_mcp: {
    dot: 'bg-sky-400',
    tag: 'text-sky-700 dark:text-sky-300 border-sky-500/30 bg-sky-500/10',
    border: 'border-sky-500/30',
  },
  billing_khata_mcp: {
    dot: 'bg-violet-400',
    tag: 'text-violet-700 dark:text-violet-300 border-violet-500/30 bg-violet-500/10',
    border: 'border-violet-500/30',
  },
  restock_mcp: {
    dot: 'bg-emerald-400',
    tag: 'text-emerald-700 dark:text-emerald-300 border-emerald-500/30 bg-emerald-500/10',
    border: 'border-emerald-500/30',
  },
};

const DEFAULT_SAMPLE_ARGS: Record<string, Record<string, unknown>> = {
  list_inventory: { filter: 'low_stock' },
  lookup_sku: { query: 'amul doodh', limit: 3 },
  get_morning_briefing_data: {},
  deduct_stock_fefo: { sku_query: 'amul milk', quantity: 1, unit: 'pouch' },
  add_stock_batch: { sku_query: 'amul milk', qty: 5, unit_cost: 25 },
  create_sku: { name: 'Parle-G Gold 100g', category: 'Snacks', base_unit: 'pack', selling_price: 10, opening_qty: 20 },
  get_khata_ledger: {},
  list_recent_transactions: { limit: 10 },
  create_customer: { name: 'Demo Customer', phone: '+91 98200 11223', credit_limit: 2500 },
  record_khata_payment: { customer_query: 'Sharma ji', amount: 100, payment_method: 'UPI' },
  list_suppliers: {},
  analyze_restock_needs: { include_near_threshold: true },
  generate_whatsapp_restock_orders: {},
  create_supplier: { name: 'Metro Cash & Carry', contact_name: 'Suresh', whatsapp_phone: '+91 98200 55443', category: 'General Wholesale', lead_time_days: 2 },
};

type ToolDetail = {
  name: string;
  description: string;
  sampleArgs?: Record<string, unknown>;
};

type ExtendedServerHealth = SystemTopologySnapshot['mcpServers'][number] & {
  toolDetails?: ToolDetail[];
};

export default function TopologyPage() {
  const { traces, sseConnected, refreshDashboard, showToast } = useShop();
  const [topology, setTopology] = useState<SystemTopologySnapshot | null>(null);
  const [loading, setLoading] = useState(true);
  const [pinging, setPinging] = useState<McpServerName | null>(null);
  const [selectedMcp, setSelectedMcp] = useState<McpServerName | null>(null);

  // Interactive MCP Tool Playground state
  const [playServer, setPlayServer] = useState<McpServerName>('inventory_mcp');
  const [playTool, setPlayTool] = useState<string>('list_inventory');
  const [playArgsText, setPlayArgsText] = useState<string>('{\n  "filter": "low_stock"\n}');
  const [playRunning, setPlayRunning] = useState(false);
  const [playResult, setPlayResult] = useState<{
    ok: boolean;
    latencyMs: number;
    summary: string;
    data: unknown;
    sqliteDiff?: unknown[];
  } | null>(null);
  const [copiedJson, setCopiedJson] = useState(false);

  const loadTopology = useCallback(async () => {
    setLoading(true);
    try {
      const snap = await fetchSystemTopology();
      setTopology(snap);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to probe MCP topology');
    } finally {
      setLoading(false);
    }
  }, [showToast]);

  useEffect(() => {
    void loadTopology();
  }, [loadTopology]);

  const servers = (topology?.mcpServers ?? []) as ExtendedServerHealth[];

  const activePlayServerObj = useMemo(
    () => servers.find((s) => s.server === playServer) ?? servers[0] ?? null,
    [servers, playServer]
  );

  const activeTools: ToolDetail[] = useMemo(() => {
    if (!activePlayServerObj) return [];
    if (activePlayServerObj.toolDetails?.length) return activePlayServerObj.toolDetails;
    return activePlayServerObj.tools.map((name) => ({
      name,
      description: `Invoke ${name} on ${activePlayServerObj.server}`,
      sampleArgs: DEFAULT_SAMPLE_ARGS[name] ?? {},
    }));
  }, [activePlayServerObj]);

  const selectPlaygroundTool = (server: McpServerName, toolName: string, sample?: Record<string, unknown>) => {
    setPlayServer(server);
    setPlayTool(toolName);
    const argsObj = sample ?? DEFAULT_SAMPLE_ARGS[toolName] ?? {};
    setPlayArgsText(JSON.stringify(argsObj, null, 2));
    setPlayResult(null);
  };

  const handleRunPlayground = async () => {
    let parsedArgs: Record<string, unknown> = {};
    try {
      parsedArgs = playArgsText.trim() ? (JSON.parse(playArgsText) as Record<string, unknown>) : {};
    } catch {
      showToast('Invalid JSON in arguments box.');
      return;
    }

    setPlayRunning(true);
    try {
      const res = await invokeMcpTool(playServer, playTool, parsedArgs);
      setPlayResult({
        ok: res.ok,
        latencyMs: res.latencyMs,
        summary: res.summary,
        data: res.data,
        sqliteDiff: res.sqliteDiff,
      });
      showToast(`${playServer}.${playTool} succeeded in ${res.latencyMs}ms`);
      await Promise.all([loadTopology(), refreshDashboard({ broadcast: true, silent: true })]);
    } catch (err) {
      showToast(err instanceof Error ? err.message : `Failed executing ${playTool}`);
    } finally {
      setPlayRunning(false);
    }
  };

  const handleTestMcp = async (server: McpServerName) => {
    setPinging(server);
    try {
      const res = await pingMcpServer(server);
      showToast(`${res.server}.${res.tool} OK (${res.latencyMs}ms) — ${res.summary}`);
      await loadTopology();
    } catch (err) {
      showToast(err instanceof Error ? err.message : `Failed pinging ${server}`);
    } finally {
      setPinging(null);
    }
  };

  const openInNewTab = (href: string) => {
    window.open(href, '_blank', 'noopener,noreferrer');
  };

  const copyResponse = async () => {
    if (!playResult) return;
    try {
      await navigator.clipboard.writeText(JSON.stringify(playResult.data, null, 2));
      setCopiedJson(true);
      setTimeout(() => setCopiedJson(false), 1500);
    } catch {
      // ignore
    }
  };

  return (
    <div className="space-y-6 pb-16">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-[-0.02em] text-[var(--text-primary)]">
            MCP Command Center &amp; Topology
          </h1>
          <p className="mt-1 text-xs text-[var(--text-muted)]">
            Inspect decoupled Streamable HTTP MCP servers, execute live JSON-RPC tools, and launch
            multi-tab ERP workspaces
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => openInNewTab('/settings/mcp-topology')}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3 py-1.5 text-xs font-medium text-[var(--text-secondary)] hover:bg-[var(--bg-elevated)] cursor-pointer"
          >
            <ExternalLink className="h-3.5 w-3.5 text-[var(--text-secondary)]" />
            Open in New Tab
          </button>
          <button
            type="button"
            disabled={loading}
            onClick={() => void loadTopology()}
            className="inline-flex items-center gap-1.5 rounded-lg torus-btn-primary px-3 py-1.5 text-xs font-semibold  cursor-pointer disabled:opacity-50"
          >
            {loading ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <RefreshCw className="h-3.5 w-3.5" />
            )}
            Probe All MCPs
          </button>
        </div>
      </div>

      {/* Layer 1: Multi-Tab ERP Workspaces */}
      <div className="space-y-2.5">
        <div className="flex items-center justify-between text-[11px] font-medium uppercase tracking-[0.07em] text-[var(--text-muted)]">
          <span>Layer 1 · Multi-Tab ERP Workspaces (Auto-synced across tabs &amp; devices)</span>
          <span className="hidden sm:inline font-mono text-[10px] text-zinc-600">
            Click ↗ to open any module in its own tab
          </span>
        </div>

        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3">
          {WORKSPACE_CONTAINERS.map((wc) => {
            const highlighted = !selectedMcp || wc.mcps.includes(selectedMcp);
            const count = topology?.database.tables[wc.tableKey] ?? 0;
            return (
              <div
                key={wc.name}
                className={`rounded-xl border bg-[var(--bg-surface)] p-3.5 transition-all flex flex-col justify-between gap-2.5 ${
                  highlighted
                    ? 'border-white/[0.11] opacity-100'
                    : 'border-white/[0.04] opacity-35'
                }`}
              >
                <div className="flex items-start justify-between gap-1">
                  <div className="text-xs font-semibold text-[var(--text-primary)] leading-tight">{wc.name}</div>
                  <button
                    type="button"
                    onClick={() => openInNewTab(wc.href)}
                    title={`Open ${wc.name} in a new browser tab`}
                    className="rounded p-1 text-[var(--text-muted)] hover:opacity-90/[0.08] hover:text-[var(--text-primary)] cursor-pointer shrink-0"
                  >
                    <ExternalLink className="h-3 w-3" />
                  </button>
                </div>

                <div className="font-mono text-sm font-semibold text-[var(--text-primary)] tabular-nums">
                  {count}{' '}
                  <span className="text-[10px] font-normal text-[var(--text-muted)]">{wc.unit}</span>
                </div>

                <div className="flex flex-wrap gap-1">
                  {wc.mcps.map((m) => (
                    <span
                      key={m}
                      className={`inline-flex items-center gap-1 rounded border px-1.5 py-0.5 font-mono text-[9px] ${MCP_ACCENTS[m].tag}`}
                    >
                      <span className={`h-1 w-1 rounded-full ${MCP_ACCENTS[m].dot}`} />
                      {m.replace('_mcp', '')}
                    </span>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Connector Arrow */}
      <div className="flex items-center justify-center gap-2 text-[11px] font-mono text-[var(--text-muted)]">
        <ArrowDown className="h-3.5 w-3.5" />
        <span>HTTP REST + SSE + BroadcastChannel Live Sync</span>
        <ArrowDown className="h-3.5 w-3.5" />
      </div>

      {/* Layer 2: Central Hono API Orchestrator */}
      <div className="rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface)] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-[var(--border-strong)] bg-[var(--bg-input)] text-[var(--text-primary)]">
            <Cpu className="h-5 w-5" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-sm font-semibold text-[var(--text-primary)]">
                Torus API Orchestrator (Hono + Multi-Key AI Router)
              </h2>
              <span className="inline-flex items-center gap-1 rounded-full border border-emerald-500/35 bg-emerald-500/10 px-2 py-0.5 font-mono text-[10px] text-emerald-700 dark:text-emerald-300">
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
                ONLINE
              </span>
            </div>
            <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
              Runtime: <span className="font-mono text-[var(--text-secondary)]">{topology?.runtime || '...'}</span>{' '}
              · AI:{' '}
              <span className="font-mono text-[var(--text-secondary)]">
                {topology?.orchestrator.llmProvider || 'Loading...'}
              </span>{' '}
              · SSE:{' '}
              <span className={sseConnected ? 'text-emerald-700 dark:text-emerald-400 font-mono' : 'text-[var(--text-muted)] font-mono'}>
                {sseConnected ? 'connected' : 'idle'}
              </span>
            </p>
          </div>
        </div>

        <div className="font-mono text-xs text-[var(--text-secondary)] tabular-nums">
          {traces.length} live trace(s)
        </div>
      </div>

      {/* Layer 3: 3 Decoupled MCP Server Containers */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        {servers.map((node) => {
          const accent = MCP_ACCENTS[node.server];
          const active = selectedMcp === node.server;
          const serverTraces = traces.filter((t) => t.server === node.server);
          const avgMs =
            serverTraces.length > 0
              ? Math.round(
                  serverTraces.reduce((s, t) => s + t.latencyMs, 0) / serverTraces.length
                )
              : node.latencyMs;

          return (
            <div
              key={node.server}
              onClick={() => setSelectedMcp(active ? null : node.server)}
              className={`rounded-xl border bg-[var(--bg-surface)] p-4 flex flex-col justify-between gap-4 cursor-pointer transition-all ${
                active ? 'border-[var(--border-strong)] bg-[var(--bg-elevated)]' : 'border-[var(--border-hairline)] hover:border-[var(--border-strong)]'
              }`}
            >
              <div className="space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Server className="h-4 w-4 text-[var(--text-secondary)]" />
                    <div>
                      <div className="text-xs font-semibold text-[var(--text-primary)]">{node.label}</div>
                      <div className="font-mono text-[10px] text-[var(--text-muted)]">{node.server}</div>
                    </div>
                  </div>
                  <span
                    className={`inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 font-mono text-[10px] ${
                      node.status === 'online'
                        ? 'border-emerald-500/35 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
                        : 'border-rose-500/35 bg-rose-500/10 text-rose-700 dark:text-rose-300'
                    }`}
                  >
                    <span
                      className={`h-1.5 w-1.5 rounded-full ${
                        node.status === 'online' ? 'bg-emerald-400' : 'bg-rose-400'
                      }`}
                    />
                    {node.status.toUpperCase()} · {avgMs}ms
                  </span>
                </div>

                <div className="rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-input)] px-2.5 py-2 font-mono text-[10px] text-[var(--text-secondary)] space-y-1">
                  <div className="truncate">Endpoint: {node.endpoint}</div>
                  <div>
                    Transport: <span className="text-[var(--text-primary)]">{node.transport}</span> · Calls:{' '}
                    <span className="text-[var(--text-primary)]">{serverTraces.length}</span>
                  </div>
                </div>

                <div>
                  <div className="text-[10px] uppercase tracking-wider text-[var(--text-muted)] mb-1.5">
                    Registered Tools ({node.tools.length}) — click to test in Playground
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {node.tools.map((tool) => {
                      const td = node.toolDetails?.find((d) => d.name === tool);
                      return (
                        <button
                          key={tool}
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            selectPlaygroundTool(node.server, tool, td?.sampleArgs);
                          }}
                          className={`rounded border px-1.5 py-0.5 font-mono text-[10px] hover:brightness-125 transition-all cursor-pointer ${accent.tag}`}
                        >
                          {tool}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>

              <div className="flex items-center justify-between pt-2 border-t border-[var(--border-hairline)]">
                <span className="text-[11px] text-[var(--text-muted)]">
                  {node.connectedWorkspaces.length} modules linked
                </span>
                <button
                  type="button"
                  disabled={pinging === node.server}
                  onClick={(e) => {
                    e.stopPropagation();
                    void handleTestMcp(node.server);
                  }}
                  className="inline-flex items-center gap-1 rounded-md border border-[var(--border-strong)] bg-[var(--bg-elevated)] px-2.5 py-1 text-[11px] font-medium text-[var(--text-primary)] hover:bg-[var(--bg-hover)] cursor-pointer disabled:opacity-50"
                >
                  {pinging === node.server ? (
                    <Loader2 className="h-3 w-3 animate-spin" />
                  ) : (
                    <Play className="h-3 w-3" />
                  )}
                  Ping Server
                </button>
              </div>
            </div>
          );
        })}
      </div>

      {/* Interactive Live MCP Tool Playground */}
      <div className="rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface)] overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3.5 border-b border-[var(--border-hairline)] bg-[var(--bg-surface)]">
          <div className="flex items-center gap-2">
            <Wrench className="h-4 w-4 text-emerald-700 dark:text-emerald-400" />
            <div>
              <h3 className="text-sm font-semibold text-[var(--text-primary)]">
                Interactive MCP Tool Playground
              </h3>
              <p className="text-[11px] text-[var(--text-secondary)]">
                Invoke any registered MCP tool live over Streamable HTTP and inspect real DB diffs
              </p>
            </div>
          </div>
          <div className="flex items-center gap-1.5">
            {(['inventory_mcp', 'billing_khata_mcp', 'restock_mcp'] as McpServerName[]).map((srv) => (
              <button
                key={srv}
                type="button"
                onClick={() => {
                  const sObj = servers.find((x) => x.server === srv);
                  const firstTool = sObj?.tools[0] || 'list_inventory';
                  const td = sObj?.toolDetails?.find((d) => d.name === firstTool);
                  selectPlaygroundTool(srv, firstTool, td?.sampleArgs);
                }}
                className={`rounded-md px-2.5 py-1 font-mono text-[11px] transition-colors cursor-pointer ${
                  playServer === srv
                    ? 'bg-[var(--bg-active-nav)] text-[var(--text-primary)] font-semibold'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                {srv.replace('_mcp', '')}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 divide-y lg:divide-y-0 lg:divide-x divide-[var(--border-hairline)]">
          {/* Tool List */}
          <div className="lg:col-span-4 p-3 space-y-1.5 max-h-[360px] overflow-y-auto">
            {activeTools.map((t) => {
              const selected = playTool === t.name;
              return (
                <button
                  key={t.name}
                  type="button"
                  onClick={() => selectPlaygroundTool(playServer, t.name, t.sampleArgs)}
                  className={`w-full rounded-lg border p-2.5 text-left transition-all cursor-pointer ${
                    selected
                      ? 'border-emerald-500/45 bg-emerald-500/[0.08]'
                      : 'border-[var(--border-hairline)] bg-[var(--bg-input)] hover:border-[var(--border-strong)]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-xs font-semibold text-[var(--text-primary)]">{t.name}</span>
                    {selected && (
                      <span className="font-mono text-[9px] text-emerald-700 dark:text-emerald-400 uppercase">Selected</span>
                    )}
                  </div>
                  <p className="mt-1 text-[11px] text-[var(--text-secondary)] line-clamp-2">{t.description}</p>
                </button>
              );
            })}
          </div>

          {/* Arguments + Execute + Live JSON Output */}
          <div className="lg:col-span-8 p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 font-mono text-xs text-[var(--text-primary)]">
                <Terminal className="h-3.5 w-3.5 text-emerald-700 dark:text-emerald-400" />
                <span>{playServer}</span>
                <span className="text-[var(--text-muted)]">/</span>
                <span className="text-emerald-700 dark:text-emerald-300 font-semibold">{playTool}</span>
              </div>
              <button
                type="button"
                disabled={playRunning}
                onClick={() => void handleRunPlayground()}
                className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-500 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-emerald-600 cursor-pointer disabled:opacity-50"
              >
                {playRunning ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Play className="h-3.5 w-3.5" />
                )}
                Execute Live Tool
              </button>
            </div>

            <div>
              <label className="block text-[10px] font-semibold uppercase tracking-wider text-[var(--text-muted)] mb-1">
                JSON Arguments
              </label>
              <textarea
                rows={4}
                value={playArgsText}
                onChange={(e) => setPlayArgsText(e.target.value)}
                spellCheck={false}
                className="w-full rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-input)] p-3 font-mono text-xs text-[var(--text-primary)] focus:border-emerald-500/40 focus:outline-none"
              />
            </div>

            {playResult && (
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2 text-xs">
                    <span className="rounded-full bg-emerald-500/15 px-2 py-0.5 font-mono text-[10px] text-emerald-700 dark:text-emerald-300">
                      OK · {playResult.latencyMs}ms
                    </span>
                    <span className="text-[var(--text-secondary)] truncate">{playResult.summary}</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => void copyResponse()}
                    className="inline-flex items-center gap-1 rounded-md border border-[var(--border-hairline)] px-2 py-1 text-[10px] text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
                  >
                    {copiedJson ? <Check className="h-3 w-3 text-emerald-700 dark:text-emerald-400" /> : <Copy className="h-3 w-3" />}
                    {copiedJson ? 'Copied' : 'Copy JSON'}
                  </button>
                </div>

                {playResult.sqliteDiff && playResult.sqliteDiff.length > 0 && (
                  <div className="rounded-lg border border-amber-500/25 bg-amber-500/[0.06] px-3 py-2 font-mono text-[10px] text-amber-200">
                    DB Mutations Recorded: {playResult.sqliteDiff.length} row(s) updated
                  </div>
                )}

                <pre className="rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-input)] p-3 font-mono text-[11px] text-[var(--text-secondary)] max-h-56 overflow-auto">
                  {JSON.stringify(playResult.data, null, 2)}
                </pre>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Layer 4: Shared Database + Live MCP Call Stream */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-6 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-4 space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Database className="h-4 w-4 text-[var(--text-secondary)]" />
              <h3 className="text-xs font-semibold text-[var(--text-primary)]">
                Shared Database ({topology?.database.dialect.toUpperCase() || 'SQLITE'})
              </h3>
            </div>
            <span className="font-mono text-[10px] text-[var(--text-muted)]">db/schema.sql</span>
          </div>

          <div className="grid grid-cols-3 gap-2">
            {Object.entries(topology?.database.tables ?? {}).map(([tbl, cnt]) => (
              <div
                key={tbl}
                className="rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-input)] px-2.5 py-2"
              >
                <div className="font-mono text-[10px] text-[var(--text-muted)] truncate">{tbl}</div>
                <div className="mt-0.5 font-mono text-sm font-semibold text-[var(--text-primary)] tabular-nums">
                  {cnt}
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="lg:col-span-6 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-4 space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Activity className="h-4 w-4 text-emerald-700 dark:text-emerald-400" />
              <h3 className="text-xs font-semibold text-[var(--text-primary)]">Live MCP Traffic</h3>
            </div>
            <span className="inline-flex items-center gap-1 font-mono text-[10px] text-[var(--text-muted)]">
              <Code2 className="h-3 w-3" />
              Real-time SSE
            </span>
          </div>

          <div className="space-y-1.5 max-h-48 overflow-y-auto">
            {traces.length === 0 ? (
              <div className="py-6 text-center text-xs text-[var(--text-muted)]">
                Execute any tool in the Playground above or speak to Torus to watch live JSON-RPC
                traffic.
              </div>
            ) : (
              traces.slice(0, 10).map((tr) => (
                <div
                  key={tr.id}
                  className="flex items-center justify-between gap-2 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-input)] px-3 py-2 text-[11px] font-mono"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <span
                      className={`h-1.5 w-1.5 rounded-full shrink-0 ${MCP_ACCENTS[tr.server].dot}`}
                    />
                    <span className="text-[var(--text-secondary)] shrink-0">{tr.server}</span>
                    <span className="text-[var(--text-primary)] truncate">{tr.tool}</span>
                  </div>
                  <span className="text-emerald-700 dark:text-emerald-400 shrink-0 tabular-nums">{tr.latencyMs}ms</span>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
