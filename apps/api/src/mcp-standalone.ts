import path from 'node:path';
import { serve } from '@hono/node-server';
import { Hono } from 'hono';
import { cors } from 'hono/cors';
import { SqliteAdapter } from '@torus/db/sqlite';
import { handleBillingMcpRequest } from '@torus/mcp-billing';
import { handleInventoryMcpRequest } from '@torus/mcp-inventory';
import { handleRestockMcpRequest } from '@torus/mcp-restock';

const SERVICE = (process.env.MCP_SERVICE || 'inventory').toLowerCase();
const DEFAULT_PORTS: Record<string, number> = {
  inventory: 4001,
  billing: 4002,
  restock: 4003,
};
const PORT = Number(process.env.MCP_PORT || DEFAULT_PORTS[SERVICE] || 4001);
const DB_PATH = process.env.SQLITE_DB_PATH || path.resolve(process.cwd(), 'data/shop.db');

const db = new SqliteAdapter(DB_PATH);
await db.ensureSeeded();

const app = new Hono();
app.use('*', cors());

app.get('/health', (c) =>
  c.json({
    status: 'ok',
    service: `${SERVICE}_mcp`,
    transport: 'streamable_http',
    db: DB_PATH,
  })
);

if (SERVICE === 'inventory') {
  app.all('/mcp/inventory', (c) => handleInventoryMcpRequest(c.req.raw, db));
} else if (SERVICE === 'billing') {
  app.all('/mcp/billing', (c) => handleBillingMcpRequest(c.req.raw, db));
} else if (SERVICE === 'restock') {
  app.all('/mcp/restock', (c) => handleRestockMcpRequest(c.req.raw, db));
} else {
  throw new Error(`Unknown MCP_SERVICE: ${SERVICE}`);
}

console.log(
  `[${SERVICE}_mcp] Decoupled Streamable HTTP MCP server listening on http://0.0.0.0:${PORT}/mcp/${SERVICE} (SQLite WAL: ${DB_PATH})`
);

serve({
  fetch: app.fetch,
  port: PORT,
  hostname: '0.0.0.0',
});
