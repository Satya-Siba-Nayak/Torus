import { Hono } from 'hono';
import { cors } from 'hono/cors';
import { HTTPException } from 'hono/http-exception';
import { sanitizeAttemptReason } from './ai/key-pool.js';
import { createAddonRoutes } from './routes/addons.js';
import {
  createAppRouteContext,
  type AppBindings,
  type AppFactoryOptions,
} from './routes/context.js';
import { createCrmRoutes } from './routes/crm.js';
import { createInventoryRoutes } from './routes/inventory.js';
import { createMcpRoutes } from './routes/mcp.js';
import { createSalesInvoicingRoutes } from './routes/sales-invoicing.js';
import { createSupplierRoutes } from './routes/suppliers.js';
import { createSystemRoutes } from './routes/system.js';
import { createVoiceRoutes } from './routes/voice.js';

export type { AppBindings, AppContext, AppFactoryOptions } from './routes/context.js';

export function createApp(options: AppFactoryOptions) {
  const app = new Hono<{ Bindings: AppBindings }>();

  app.use('*', async (c, next) => {
    c.header('X-Content-Type-Options', 'nosniff');
    c.header('X-Frame-Options', 'DENY');
    c.header('Referrer-Policy', 'strict-origin-when-cross-origin');
    await next();
    try {
      if (!c.res.headers.has('X-Content-Type-Options')) {
        c.res.headers.set('X-Content-Type-Options', 'nosniff');
      }
      if (!c.res.headers.has('X-Frame-Options')) {
        c.res.headers.set('X-Frame-Options', 'DENY');
      }
      if (!c.res.headers.has('Referrer-Policy')) {
        c.res.headers.set('Referrer-Policy', 'strict-origin-when-cross-origin');
      }
    } catch {
      // Remote proxy responses may expose immutable headers
    }
  });

  app.onError((err, c) => {
    console.error('[torus-api] Request error:', err);
    if (err instanceof HTTPException) {
      const msg = err.status >= 500 ? 'Internal server error' : sanitizeAttemptReason(err);
      return c.json({ error: msg || 'Request failed' }, err.status);
    }
    const raw = err instanceof Error ? err.message : String(err);
    const looksInternal =
      /sqlite|d1_error|\bsql\b|syntax error|no such table|no such column|constraint|at\s+\S+\s+\(|typeerror|referenceerror|rangeerror/i.test(
        raw
      );
    const safeMessage =
      looksInternal || !raw ? 'Internal server error' : sanitizeAttemptReason(raw);
    return c.json({ error: safeMessage }, 500);
  });

  app.use('/api/*', cors());
  app.use('/mcp/*', cors());

  const ctx = createAppRouteContext(options);

  app.route('/', createMcpRoutes(ctx));
  app.route('/', createSystemRoutes(ctx));
  app.route('/', createVoiceRoutes(ctx));
  app.route('/', createInventoryRoutes(ctx));
  app.route('/', createSupplierRoutes(ctx));
  app.route('/', createCrmRoutes(ctx));
  app.route('/', createSalesInvoicingRoutes(ctx));
  app.route('/', createAddonRoutes(ctx));

  return app;
}
