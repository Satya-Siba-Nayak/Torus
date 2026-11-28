import fs from 'node:fs';
import path from 'node:path';
import { serve } from '@hono/node-server';
import { serveStatic } from '@hono/node-server/serve-static';
import { SqliteAdapter } from '@torus/db/sqlite';
import { createApp } from './app.js';

const PORT = Number(process.env.PORT || 3000);
const DB_PATH = process.env.SQLITE_DB_PATH || path.resolve(process.cwd(), 'data/shop.db');

const db = new SqliteAdapter(DB_PATH);
await db.ensureSeeded();

const inventoryUrl = process.env.INVENTORY_MCP_URL;
const billingUrl = process.env.BILLING_MCP_URL;
const restockUrl = process.env.RESTOCK_MCP_URL;
const hasRemoteMcp = Boolean(inventoryUrl && billingUrl && restockUrl);

const app = createApp({
  getDb: () => db,
  mcpConfig: {
    inventoryUrl,
    billingUrl,
    restockUrl,
    useInProcessWorkerDispatch: !hasRemoteMcp,
  },
  proxyRemoteMcpEndpoints: hasRemoteMcp,
  envSettings: {
    sarvamApiKey: process.env.SARVAM_API_KEY,
    geminiApiKey: process.env.GEMINI_API_KEY,
    groqApiKey: process.env.GROQ_API_KEY,
    openrouterApiKey: process.env.OPENROUTER_API_KEY,
    geminiModel: process.env.GEMINI_MODEL || 'gemini-3.8-flash',
    groqModel: process.env.GROQ_MODEL || 'llama-3.3-70b-versatile',
    openrouterModel: process.env.OPENROUTER_MODEL || 'openrouter/free',
  },
});

// Serve static Next.js SPA export (built into apps/web/out)
const staticCandidates = [
  process.env.STATIC_DIR || '',
  path.resolve(process.cwd(), 'apps/web/out'),
  path.resolve(process.cwd(), '../web/out'),
  '/app/apps/web/out',
].filter(Boolean);

const staticRoot = staticCandidates.find((dir) => fs.existsSync(path.join(dir, 'index.html')));

if (staticRoot) {
  const relRoot = path.relative(process.cwd(), staticRoot) || '.';
  app.use('/*', serveStatic({ root: relRoot }));
  app.get('*', (c) => {
    const reqPath = new URL(c.req.url).pathname.replace(/\/+$/, '');
    if (reqPath && reqPath !== '/') {
      const safeRel = reqPath.replace(/^\/+/, '');
      const htmlCandidate = path.join(staticRoot, `${safeRel}.html`);
      const indexCandidate = path.join(staticRoot, safeRel, 'index.html');
      if (htmlCandidate.startsWith(staticRoot) && fs.existsSync(htmlCandidate)) {
        return c.html(fs.readFileSync(htmlCandidate, 'utf8'));
      }
      if (indexCandidate.startsWith(staticRoot) && fs.existsSync(indexCandidate)) {
        return c.html(fs.readFileSync(indexCandidate, 'utf8'));
      }
    }
    const html = fs.readFileSync(path.join(staticRoot, 'index.html'), 'utf8');
    return c.html(html);
  });
} else {
  app.get('/', (c) =>
    c.json({
      service: 'Torus KiranaOS API Gateway',
      note: 'Static frontend not built yet. Run npm run build:web or use Next.js dev server.',
    })
  );
}

console.log(
  `[torus-gateway] Listening on http://0.0.0.0:${PORT} | DB=${DB_PATH} (WAL) | MCP=${hasRemoteMcp ? 'decoupled-http' : 'in-process-http'} | Static=${staticRoot ?? 'none'}`
);

serve({
  fetch: app.fetch,
  port: PORT,
  hostname: '0.0.0.0',
});
