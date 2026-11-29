import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';
import type { DbAdapter } from '@torus/db';
import { handleBillingMcpRequest } from '@torus/mcp-billing';
import { handleInventoryMcpRequest } from '@torus/mcp-inventory';
import { handleRestockMcpRequest } from '@torus/mcp-restock';
import type { McpServerName, McpTraceEvent, SqliteDiffEntry } from '@torus/shared';
import { emitTrace } from './trace-bus.js';

export interface McpEndpointsConfig {
  inventoryUrl?: string;
  billingUrl?: string;
  restockUrl?: string;
  useInProcessWorkerDispatch?: boolean;
}

export interface McpToolCallOutcome<T = Record<string, unknown>> {
  data: T;
  summary: string;
  sqliteDiff: SqliteDiffEntry[];
  trace: McpTraceEvent;
}

export class McpOrchestratorClient {
  constructor(
    private readonly db: DbAdapter,
    private readonly config: McpEndpointsConfig
  ) {}

  private getServerUrl(server: McpServerName): string {
    if (server === 'inventory_mcp') {
      return this.config.inventoryUrl || 'http://local.mcp/mcp/inventory';
    }
    if (server === 'billing_khata_mcp') {
      return this.config.billingUrl || 'http://local.mcp/mcp/billing';
    }
    return this.config.restockUrl || 'http://local.mcp/mcp/restock';
  }

  private getInProcessHandler(
    server: McpServerName
  ): (request: Request, db: DbAdapter) => Promise<Response> {
    if (server === 'inventory_mcp') return handleInventoryMcpRequest;
    if (server === 'billing_khata_mcp') return handleBillingMcpRequest;
    return handleRestockMcpRequest;
  }

  async probeServer(server: McpServerName): Promise<{
    server: McpServerName;
    endpoint: string;
    transport: 'streamable_http' | 'worker_mcp_http';
    status: 'online' | 'offline';
    latencyMs: number;
    tools: string[];
    toolMeta: Array<{ name: string; description: string }>;
    error?: string;
  }> {
    const start = performance.now();
    const useRemote =
      !this.config.useInProcessWorkerDispatch &&
      Boolean(
        (server === 'inventory_mcp' && this.config.inventoryUrl) ||
          (server === 'billing_khata_mcp' && this.config.billingUrl) ||
          (server === 'restock_mcp' && this.config.restockUrl)
      );

    const endpoint = this.getServerUrl(server);
    const url = new URL(endpoint);
    const customFetch: typeof fetch = useRemote
      ? (input, init) => fetch(input, init)
      : async (input, init) => {
          const req =
            input instanceof Request
              ? input
              : new Request(typeof input === 'string' ? input : input.toString(), init);
          return this.getInProcessHandler(server)(req, this.db);
        };

    const client = new Client({ name: 'torus-probe', version: '1.0.0' }, { capabilities: {} });
    const transport = new StreamableHTTPClientTransport(url, { fetch: customFetch });
    try {
      await client.connect(transport);
      const listed = await client.listTools();
      const latencyMs = Math.max(1, Math.round(performance.now() - start));
      return {
        server,
        endpoint: useRemote ? endpoint : `/mcp/${server.split('_')[0]}`,
        transport: useRemote ? 'streamable_http' : 'worker_mcp_http',
        status: 'online',
        latencyMs,
        tools: (listed.tools ?? []).map((t) => t.name),
        toolMeta: (listed.tools ?? []).map((t) => ({
          name: t.name,
          description: t.description || '',
        })),
      };
    } catch (err) {
      const latencyMs = Math.max(1, Math.round(performance.now() - start));
      return {
        server,
        endpoint: useRemote ? endpoint : `/mcp/${server.split('_')[0]}`,
        transport: useRemote ? 'streamable_http' : 'worker_mcp_http',
        status: 'offline',
        latencyMs,
        tools: [],
        toolMeta: [],
        error: err instanceof Error ? err.message : String(err),
      };
    } finally {
      try {
        await client.close();
      } catch {
        // ignore
      }
    }
  }

  async callTool<T = Record<string, unknown>>(
    server: McpServerName,
    tool: string,
    args: Record<string, unknown>,
    meta: { traceId: string; mode: 'live_ai' | 'zero_key_demo' }
  ): Promise<McpToolCallOutcome<T>> {
    const start = performance.now();
    const useRemote =
      !this.config.useInProcessWorkerDispatch &&
      Boolean(
        (server === 'inventory_mcp' && this.config.inventoryUrl) ||
          (server === 'billing_khata_mcp' && this.config.billingUrl) ||
          (server === 'restock_mcp' && this.config.restockUrl)
      );

    const url = new URL(this.getServerUrl(server));
    const customFetch: typeof fetch = useRemote
      ? (input, init) => fetch(input, init)
      : async (input, init) => {
          const req =
            input instanceof Request
              ? input
              : new Request(typeof input === 'string' ? input : input.toString(), init);
          return this.getInProcessHandler(server)(req, this.db);
        };

    const client = new Client(
      { name: 'torus-orchestrator', version: '1.0.0' },
      { capabilities: {} }
    );
    const transport = new StreamableHTTPClientTransport(url, {
      fetch: customFetch,
    });

    try {
      await client.connect(transport);
      const result = await client.callTool({ name: tool, arguments: args });
      const latencyMs = Math.max(1, Math.round(performance.now() - start));

      const textBlock = Array.isArray(result.content)
        ? result.content.find((c): c is { type: 'text'; text: string } => c.type === 'text')
        : undefined;

      let parsed: {
        data?: T;
        summary?: string;
        sqliteDiff?: SqliteDiffEntry[];
        error?: string;
      } = {};
      if (textBlock?.text) {
        try {
          parsed = JSON.parse(textBlock.text);
        } catch {
          parsed = { summary: textBlock.text };
        }
      }

      const isErr = Boolean(result.isError || parsed.error);
      const trace: McpTraceEvent = {
        id: `tr_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
        traceId: meta.traceId,
        timestamp: new Date().toISOString(),
        server,
        tool,
        arguments: args,
        resultSummary: parsed.error || parsed.summary || `${tool} completed`,
        sqliteDiff: parsed.sqliteDiff ?? [],
        latencyMs,
        status: isErr ? 'error' : 'ok',
        mode: meta.mode,
        transport: useRemote ? 'streamable_http' : 'worker_mcp_http',
      };
      emitTrace(trace);

      if (isErr) {
        throw new Error(parsed.error || `MCP tool ${server}.${tool} failed`);
      }

      return {
        data: (parsed.data ?? {}) as T,
        summary: parsed.summary || `${tool} succeeded`,
        sqliteDiff: parsed.sqliteDiff ?? [],
        trace,
      };
    } catch (err) {
      const latencyMs = Math.max(1, Math.round(performance.now() - start));
      const msg = err instanceof Error ? err.message : String(err);
      if (!msg.startsWith('MCP tool ')) {
        emitTrace({
          id: `tr_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
          traceId: meta.traceId,
          timestamp: new Date().toISOString(),
          server,
          tool,
          arguments: args,
          resultSummary: msg,
          sqliteDiff: [],
          latencyMs,
          status: 'error',
          mode: meta.mode,
          transport: useRemote ? 'streamable_http' : 'worker_mcp_http',
        });
      }
      throw err;
    } finally {
      try {
        await client.close();
      } catch {
        // Ignore close errors
      }
    }
  }
}
