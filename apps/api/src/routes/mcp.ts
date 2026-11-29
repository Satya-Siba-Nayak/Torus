import { Hono } from 'hono';
import type { DbAdapter } from '@torus/db';
import { handleBillingMcpRequest } from '@torus/mcp-billing';
import { handleInventoryMcpRequest } from '@torus/mcp-inventory';
import { handleRestockMcpRequest } from '@torus/mcp-restock';
import type { AppBindings, AppContext, AppRouteContext } from './context.js';

export function createMcpRoutes(ctx: AppRouteContext) {
  const router = new Hono<{ Bindings: AppBindings }>();

  const forwardOrHandleMcp = async (
    c: AppContext,
    remoteUrl: string | undefined,
    localHandler: (req: Request, db: DbAdapter) => Promise<Response>
  ): Promise<Response> => {
    if (ctx.options.proxyRemoteMcpEndpoints && remoteUrl) {
      const incoming = c.req.raw;
      const body =
        incoming.method !== 'GET' && incoming.method !== 'HEAD'
          ? await incoming.arrayBuffer()
          : undefined;
      return fetch(remoteUrl, {
        method: incoming.method,
        headers: {
          'content-type': incoming.headers.get('content-type') || 'application/json',
          accept: incoming.headers.get('accept') || 'application/json, text/event-stream',
        },
        body,
      });
    }
    const db = await ctx.getDb(c);
    return localHandler(c.req.raw, db);
  };

  router.all('/mcp/inventory', (c) =>
    forwardOrHandleMcp(c, ctx.options.mcpConfig.inventoryUrl, handleInventoryMcpRequest)
  );
  router.all('/mcp/billing', (c) =>
    forwardOrHandleMcp(c, ctx.options.mcpConfig.billingUrl, handleBillingMcpRequest)
  );
  router.all('/mcp/restock', (c) =>
    forwardOrHandleMcp(c, ctx.options.mcpConfig.restockUrl, handleRestockMcpRequest)
  );

  return router;
}
