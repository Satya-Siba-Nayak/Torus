'use client';

import React, { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  ArrowDown,
  Cpu,
  Database,
  ExternalLink,
  Loader2,
  Play,
  RefreshCw,
  Server,
} from 'lucide-react';
import type { McpServerName, SystemTopologySnapshot } from '@torus/shared';
import { useShop } from '@/components/ShopProvider';
import { fetchSystemTopology, pingMcpServer } from '@/lib/api';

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
    tableKey: 'crm_deals',
    unit: 'deals',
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

const MCP_ACCENTS: Record<McpServerName, { dot: string; tag: string }> = {
  inventory_mcp: { dot: 'bg-sky-400', tag: 'text-sky-300 border-sky-500/30 bg-sky-500/10' },
  billing_khata_mcp: {
    dot: 'bg-violet-400',
    tag: 'text-violet-300 border-violet-500/30 bg-violet-500/10',
  },
  restock_mcp: {
    dot: 'bg-emerald-400',
    tag: 'text-emerald-300 border-emerald-500/30 bg-emerald-500/10',
  },
};

export default function TopologyPage() {
  const { traces, sseConnected, showToast } = useShop();
  const [topology, setTopology] = useState<SystemTopologySnapshot | null>(null);
  const [loading, setLoading] = useState(true);
  const [pinging, setPinging] = useState<McpServerName | null>(null);
  const [selectedMcp, setSelectedMcp] = useState<McpServerName | null>(null);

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

  const popOutWindow = (href: string) => {
    window.open(href, '_blank', 'noopener,noreferrer,width=1360,height=880');
  };

  return (
    <div className="space-y-6 pb-16">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-[-0.02em] text-zinc-100">
            System &amp; MCP Topology
          </h1>
          <p className="mt-1 text-xs text-zinc-500">
            Live architecture map of all ERP module containers, decoupled Streamable HTTP MCP
            servers, and shared database
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => popOutWindow('/topology')}
            className="inline-flex items-center gap-1.5 rounded-lg border border-white/[0.08] bg-[#121216] px-3 py-1.5 text-xs font-medium text-zinc-300 hover:bg-[#17171C] cursor-pointer"
          >
            <ExternalLink className="h-3.5 w-3.5 text-zinc-400" />
            Pop Out Window
          </button>
          <button
            type="button"
            disabled={loading}
            onClick={() => void loadTopology()}
            className="inline-flex items-center gap-1.5 rounded-lg bg-zinc-100 px-3 py-1.5 text-xs font-semibold text-zinc-950 hover:bg-white cursor-pointer disabled:opacity-50"
          >
            {loading ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <RefreshCw className="h-3.5 w-3.5" />
            )}
            Probe MCPs
          </button>
        </div>
      </div>

      {/* Layer 1: App Workspace Containers */}
      <div className="space-y-2.5">
        <div className="flex items-center justify-between text-[11px] font-medium uppercase tracking-[0.07em] text-zinc-500">
          <span>Layer 1 · ERP Module Workspaces (Click pop-out to open in separate window)</span>
          <span className="font-mono text-[10px] text-zinc-600">Click an MCP below to highlight links</span>
        </div>

        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3">
          {WORKSPACE_CONTAINERS.map((wc) => {
            const highlighted = !selectedMcp || wc.mcps.includes(selectedMcp);
            const count = topology?.database.tables[wc.tableKey] ?? 0;
            return (
              <div
                key={wc.name}
                className={`rounded-xl border bg-[#121216] p-3.5 transition-all flex flex-col justify-between gap-2.5 ${
                  highlighted
                    ? 'border-white/[0.11] opacity-100'
                    : 'border-white/[0.04] opacity-35'
                }`}
              >
                <div className="flex items-start justify-between gap-1">
                  <div className="text-xs font-semibold text-zinc-100 leading-tight">{wc.name}</div>
                  <button
                    type="button"
                    onClick={() => popOutWindow(wc.href)}
                    title={`Open ${wc.name} in separate window`}
                    className="rounded p-1 text-zinc-500 hover:bg-white/[0.08] hover:text-zinc-100 cursor-pointer shrink-0"
                  >
                    <ExternalLink className="h-3 w-3" />
                  </button>
                </div>

                <div className="font-mono text-sm font-semibold text-zinc-200 tabular-nums">
                  {count}{' '}
                  <span className="text-[10px] font-normal text-zinc-500">{wc.unit}</span>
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
      <div className="flex items-center justify-center gap-2 text-[11px] font-mono text-zinc-500">
        <ArrowDown className="h-3.5 w-3.5" />
        <span>HTTP REST + SSE Stream (/api/*)</span>
        <ArrowDown className="h-3.5 w-3.5" />
      </div>

      {/* Layer 2: Central Hono API Orchestrator */}
      <div className="rounded-xl border border-white/[0.1] bg-[#141419] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-white/[0.1] bg-[#0B0B0E] text-zinc-200">
            <Cpu className="h-5 w-5" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-sm font-semibold text-zinc-100">
                Torus API Orchestrator (Hono + AI Router)
              </h2>
              <span className="inline-flex items-center gap-1 rounded-full border border-emerald-500/35 bg-emerald-500/10 px-2 py-0.5 font-mono text-[10px] text-emerald-300">
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
                ONLINE
              </span>
            </div>
            <p className="mt-0.5 text-xs text-zinc-400">
              Runtime: <span className="font-mono text-zinc-300">{topology?.runtime || '...'}</span>{' '}
              · Mode:{' '}
              <span className="font-mono text-zinc-300">
                {topology?.orchestrator.aiMode === 'live_ai' ? 'Live AI' : 'Zero-Key Demo'}
              </span>{' '}
              · SSE:{' '}
              <span className={sseConnected ? 'text-emerald-400 font-mono' : 'text-zinc-500 font-mono'}>
                {sseConnected ? 'connected' : 'idle'}
              </span>
            </p>
          </div>
        </div>

        <div className="font-mono text-xs text-zinc-400 tabular-nums">
          {traces.length} traces captured
        </div>
      </div>

      {/* Connector Arrow */}
      <div className="flex items-center justify-center gap-2 text-[11px] font-mono text-zinc-500">
        <ArrowDown className="h-3.5 w-3.5" />
        <span>Streamable HTTP MCP Protocol (@modelcontextprotocol/sdk JSON-RPC)</span>
        <ArrowDown className="h-3.5 w-3.5" />
      </div>

      {/* Layer 3: 3 Decoupled MCP Server Containers */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        {(topology?.mcpServers ?? []).map((node) => {
          const accent = MCP_ACCENTS[node.server];
          const active = selectedMcp === node.server;
          const callCount = traces.filter((t) => t.server === node.server).length;

          return (
            <div
              key={node.server}
              onClick={() => setSelectedMcp(active ? null : node.server)}
              className={`rounded-xl border bg-[#121216] p-4 flex flex-col justify-between gap-4 cursor-pointer transition-all ${
                active ? 'border-white/[0.25] bg-[#16161C]' : 'border-white/[0.08] hover:border-white/[0.15]'
              }`}
            >
              <div className="space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Server className="h-4 w-4 text-zinc-400" />
                    <div>
                      <div className="text-xs font-semibold text-zinc-100">{node.label}</div>
                      <div className="font-mono text-[10px] text-zinc-500">{node.server}</div>
                    </div>
                  </div>
                  <span
                    className={`inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 font-mono text-[10px] ${
                      node.status === 'online'
                        ? 'border-emerald-500/35 bg-emerald-500/10 text-emerald-300'
                        : 'border-rose-500/35 bg-rose-500/10 text-rose-300'
                    }`}
                  >
                    <span
                      className={`h-1.5 w-1.5 rounded-full ${
                        node.status === 'online' ? 'bg-emerald-400' : 'bg-rose-400'
                      }`}
                    />
                    {node.status.toUpperCase()} · {node.latencyMs}ms
                  </span>
                </div>

                <div className="rounded-lg border border-white/[0.06] bg-[#0B0B0E] px-2.5 py-2 font-mono text-[10px] text-zinc-400 space-y-1">
                  <div className="truncate">Endpoint: {node.endpoint}</div>
                  <div>
                    Transport: <span className="text-zinc-200">{node.transport}</span> · Calls:{' '}
                    <span className="text-zinc-200">{callCount}</span>
                  </div>
                </div>

                {node.error && (
                  <div className="rounded-md border border-rose-500/30 bg-rose-500/10 px-2.5 py-1.5 text-[11px] text-rose-300">
                    {node.error}
                  </div>
                )}

                <div>
                  <div className="text-[10px] uppercase tracking-wider text-zinc-500 mb-1.5">
                    Registered MCP Tools ({node.tools.length})
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {node.tools.map((tool) => (
                      <span
                        key={tool}
                        className={`rounded border px-1.5 py-0.5 font-mono text-[10px] ${accent.tag}`}
                      >
                        {tool}
                      </span>
                    ))}
                  </div>
                </div>
              </div>

              <div className="flex items-center justify-between pt-2 border-t border-white/[0.06]">
                <span className="text-[11px] text-zinc-500">
                  {node.connectedWorkspaces.length} connected modules
                </span>
                <button
                  type="button"
                  disabled={pinging === node.server}
                  onClick={(e) => {
                    e.stopPropagation();
                    void handleTestMcp(node.server);
                  }}
                  className="inline-flex items-center gap-1 rounded-md border border-white/[0.1] bg-[#18181F] px-2.5 py-1 text-[11px] font-medium text-zinc-200 hover:bg-[#22222B] cursor-pointer disabled:opacity-50"
                >
                  {pinging === node.server ? (
                    <Loader2 className="h-3 w-3 animate-spin" />
                  ) : (
                    <Play className="h-3 w-3" />
                  )}
                  Test Live Tool
                </button>
              </div>
            </div>
          );
        })}
      </div>

      {/* Connector Arrow */}
      <div className="flex items-center justify-center gap-2 text-[11px] font-mono text-zinc-500">
        <ArrowDown className="h-3.5 w-3.5" />
        <span>Shared SQLite WAL / Cloudflare D1 Adapter (@torus/db)</span>
        <ArrowDown className="h-3.5 w-3.5" />
      </div>

      {/* Layer 4: Shared Database + Live MCP Call Stream */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-6 rounded-xl border border-white/[0.08] bg-[#121216] p-4 space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Database className="h-4 w-4 text-zinc-400" />
              <h3 className="text-xs font-semibold text-zinc-100">
                Shared Database ({topology?.database.dialect.toUpperCase() || 'SQLITE'})
              </h3>
            </div>
            <span className="font-mono text-[10px] text-zinc-500">db/schema.sql</span>
          </div>

          <div className="grid grid-cols-3 gap-2">
            {Object.entries(topology?.database.tables ?? {}).map(([tbl, cnt]) => (
              <div
                key={tbl}
                className="rounded-lg border border-white/[0.06] bg-[#0B0B0E] px-2.5 py-2"
              >
                <div className="font-mono text-[10px] text-zinc-500 truncate">{tbl}</div>
                <div className="mt-0.5 font-mono text-sm font-semibold text-zinc-100 tabular-nums">
                  {cnt}
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="lg:col-span-6 rounded-xl border border-white/[0.08] bg-[#121216] p-4 space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Activity className="h-4 w-4 text-emerald-400" />
              <h3 className="text-xs font-semibold text-zinc-100">Live MCP Traffic</h3>
            </div>
            <span className="font-mono text-[10px] text-zinc-500">Real-time SSE</span>
          </div>

          <div className="space-y-1.5 max-h-48 overflow-y-auto">
            {traces.length === 0 ? (
              <div className="py-6 text-center text-xs text-zinc-500">
                Click &ldquo;Test Live Tool&rdquo; on any MCP container above to watch live JSON-RPC
                traffic.
              </div>
            ) : (
              traces.slice(0, 8).map((tr) => (
                <div
                  key={tr.id}
                  className="flex items-center justify-between gap-2 rounded-lg border border-white/[0.05] bg-[#0B0B0E] px-3 py-2 text-[11px] font-mono"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <span
                      className={`h-1.5 w-1.5 rounded-full shrink-0 ${MCP_ACCENTS[tr.server].dot}`}
                    />
                    <span className="text-zinc-400 shrink-0">{tr.server}</span>
                    <span className="text-zinc-200 truncate">{tr.tool}</span>
                  </div>
                  <span className="text-emerald-400 shrink-0 tabular-nums">{tr.latencyMs}ms</span>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
