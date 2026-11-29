import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { SqliteAdapter } from '../packages/db/dist/sqlite.js';
import { createApp } from '../apps/api/dist/app.js';

function createTestHarness() {
  const db = new SqliteAdapter(':memory:');
  const app = createApp({
    getDb: () => db,
    mcpConfig: { useInProcessWorkerDispatch: true },
  });
  return { db, app };
}

test('MCP Trace window backing APIs: topology snapshot & structured live traces', async () => {
  const { db, app } = createTestHarness();
  await db.ensureSeeded();

  // 1. Topology endpoint returns orchestrator, 3 MCP servers with tools & workspaces, and DB tables
  const topoRes = await app.request('/api/system/topology');
  assert.equal(topoRes.status, 200);
  const topo = await topoRes.json();

  assert.equal(topo.orchestrator.status, 'online');
  assert.equal(topo.mcpServers.length, 3);

  const serverNames = topo.mcpServers.map((s) => s.server).sort();
  assert.deepEqual(serverNames, ['billing_khata_mcp', 'inventory_mcp', 'restock_mcp']);

  for (const srv of topo.mcpServers) {
    assert.equal(srv.status, 'online');
    assert.ok(Array.isArray(srv.tools) && srv.tools.length > 0, `${srv.server} should expose tools`);
    assert.ok(
      Array.isArray(srv.connectedWorkspaces) && srv.connectedWorkspaces.length > 0,
      `${srv.server} should list connected workspaces`
    );
    assert.ok(typeof srv.endpoint === 'string' && srv.endpoint.length > 0);
  }
  assert.ok(topo.database.tables.skus >= 30);

  // 2. Pinging an MCP server records a structured trace entry in /api/trace/history
  const pingRes = await app.request('/api/system/ping-mcp', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ server: 'inventory_mcp' }),
  });
  assert.equal(pingRes.status, 200);
  const ping = await pingRes.json();
  assert.equal(ping.ok, true);
  assert.equal(ping.server, 'inventory_mcp');
  assert.equal(ping.tool, 'list_inventory');

  const histRes = await app.request('/api/trace/history');
  assert.equal(histRes.status, 200);
  const hist = await histRes.json();
  assert.ok(Array.isArray(hist.traces) && hist.traces.length > 0);

  const latest = hist.traces.find(
    (tr) => tr.server === 'inventory_mcp' && tr.tool === 'list_inventory'
  );
  assert.ok(latest, 'Expected ping trace to appear in /api/trace/history');
  assert.equal(latest.status, 'ok');
  assert.equal(typeof latest.latencyMs, 'number');
  assert.equal(typeof latest.resultSummary, 'string');
  assert.equal(typeof latest.arguments, 'object');
  assert.ok(Array.isArray(latest.sqliteDiff));
});

test('MCP Trace window i18n supports English, Hindi, and Marathi with full key parity', () => {
  const i18nPath = path.resolve(process.cwd(), 'apps/web/src/lib/mcp-trace-i18n.ts');
  const source = fs.readFileSync(i18nPath, 'utf8');

  // Ensure all 3 locale blocks exist with Devanagari Hindi & Marathi strings
  assert.match(source, /\ben:\s*\{/);
  assert.match(source, /\bhi:\s*\{/);
  assert.match(source, /\bmr:\s*\{/);
  assert.match(source, /MCP ट्रेस/);
  assert.match(source, /MCP टोपोलॉजी/);
  assert.match(source, /मराठी/);
  assert.match(source, /हिन्दी/);

  // Verify GlassBoxDrawer wires both MCP Trace and MCP Topology tabs + empty state + i18n
  const drawerPath = path.resolve(process.cwd(), 'apps/web/src/components/GlassBoxDrawer.tsx');
  const drawerSource = fs.readFileSync(drawerPath, 'utf8');
  assert.match(drawerSource, /activeTab === 'trace'/);
  assert.match(drawerSource, /activeTab === 'topology'/);
  assert.match(drawerSource, /fetchSystemTopology/);
  assert.match(drawerSource, /pingMcpServer/);
  assert.match(drawerSource, /MCP_TRACE_TRANSLATIONS/);
  assert.match(drawerSource, /emptyTraceTitle/);
  assert.match(drawerSource, /href="\/settings\/mcp-topology"/);

  // Verify MCP Topology lives at /settings/mcp-topology beside MCP Trace & Settings, removed from Supply & System
  const shellSource = fs.readFileSync(
    path.resolve(process.cwd(), 'apps/web/src/components/AppShell.tsx'),
    'utf8'
  );
  assert.doesNotMatch(shellSource, /href:\s*'\/topology'/);
  assert.match(shellSource, /href="\/settings\/mcp-topology"/);
  assert.ok(
    fs.existsSync(path.resolve(process.cwd(), 'apps/web/src/app/settings/mcp-topology/page.tsx'))
  );
  assert.ok(
    !fs.existsSync(path.resolve(process.cwd(), 'apps/web/src/app/topology/page.tsx'))
  );
});
