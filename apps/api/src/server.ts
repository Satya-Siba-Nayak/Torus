import fs from 'node:fs';
import path from 'node:path';
import { serve } from '@hono/node-server';
import { serveStatic } from '@hono/node-server/serve-static';
import { SqliteAdapter } from '@torus/db/sqlite';
import type { RuntimeAiSettings } from '@torus/shared';
import { parseKeyPool } from './ai/key-pool.js';
import { createApp } from './app.js';

const PORT = Number(process.env.PORT || 3000);
const DB_PATH = process.env.SQLITE_DB_PATH || path.resolve(process.cwd(), 'data/shop.db');

const db = new SqliteAdapter(DB_PATH);
await db.ensureSeeded();

const inventoryUrl = process.env.INVENTORY_MCP_URL;
const billingUrl = process.env.BILLING_MCP_URL;
const restockUrl = process.env.RESTOCK_MCP_URL;
const hasRemoteMcp = Boolean(inventoryUrl && billingUrl && restockUrl);

const sarvamApiKeys = parseKeyPool(process.env.SARVAM_API_KEYS, process.env.SARVAM_API_KEY);
const geminiApiKeys = parseKeyPool(process.env.GEMINI_API_KEYS, process.env.GEMINI_API_KEY);
const groqApiKeys = parseKeyPool(process.env.GROQ_API_KEYS, process.env.GROQ_API_KEY);
const openrouterApiKeys = parseKeyPool(
  process.env.OPENROUTER_API_KEYS,
  process.env.OPENROUTER_API_KEY
);

const validProviders = new Set(['auto', 'gemini', 'groq', 'openrouter', 'sarvam']);
const preferredEnv = process.env.PREFERRED_PROVIDER?.trim();
const preferredProvider =
  preferredEnv && validProviders.has(preferredEnv)
    ? (preferredEnv as RuntimeAiSettings['preferredProvider'])
    : undefined;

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
    sarvamApiKey: sarvamApiKeys[0],
    geminiApiKey: geminiApiKeys[0],
    groqApiKey: groqApiKeys[0],
    openrouterApiKey: openrouterApiKeys[0],
    sarvamApiKeys,
    geminiApiKeys,
    groqApiKeys,
    openrouterApiKeys,
    geminiModel: process.env.GEMINI_MODEL || 'gemini-3.8-flash',
    groqModel: process.env.GROQ_MODEL || 'llama-3.3-70b-versatile',
    openrouterModel: process.env.OPENROUTER_MODEL || 'openrouter/free',
    preferredProvider,
    hideKeySettings:
      process.env.HIDE_KEY_SETTINGS === 'true' || process.env.HIDE_KEY_SETTINGS === '1',
    adminResetPin: process.env.ADMIN_RESET_PIN?.trim() || undefined,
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
      service: 'Torus OS API Gateway',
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
