import { D1Adapter, type D1DatabaseLike } from '@torus/db';
import { createApp } from './app.js';

export interface WorkerEnv {
  DB?: D1DatabaseLike;
  ASSETS?: { fetch(request: Request): Promise<Response> };
  SARVAM_API_KEY?: string;
  GEMINI_API_KEY?: string;
  GROQ_API_KEY?: string;
  OPENROUTER_API_KEY?: string;
  GEMINI_MODEL?: string;
  GROQ_MODEL?: string;
  OPENROUTER_MODEL?: string;
}

export default {
  async fetch(request: Request, env: WorkerEnv): Promise<Response> {
    const url = new URL(request.url);
    const isApiOrMcp = url.pathname.startsWith('/api/') || url.pathname.startsWith('/mcp/');

    if (!isApiOrMcp && env.ASSETS) {
      const assetRes = await env.ASSETS.fetch(request);
      if (assetRes.status !== 404) {
        return assetRes;
      }
      const indexUrl = new URL('/index.html', url.origin);
      return env.ASSETS.fetch(new Request(indexUrl.toString(), request));
    }

    if (!env.DB) {
      return new Response(
        JSON.stringify({
          error:
            'Cloudflare D1 binding "DB" is not configured yet. In Cloudflare Dashboard go to Workers & Pages -> torus -> Settings -> Bindings -> Add D1 Database with variable name "DB" (schema & demo data auto-seed on first request).',
        }),
        {
          status: 503,
          headers: { 'content-type': 'application/json' },
        }
      );
    }

    const db = new D1Adapter(env.DB);
    const app = createApp({
      getDb: () => db,
      mcpConfig: {
        useInProcessWorkerDispatch: true,
      },
      envSettings: {
        sarvamApiKey: env.SARVAM_API_KEY,
        geminiApiKey: env.GEMINI_API_KEY,
        groqApiKey: env.GROQ_API_KEY,
        openrouterApiKey: env.OPENROUTER_API_KEY,
        geminiModel: env.GEMINI_MODEL || 'gemini-3.8-flash',
        groqModel: env.GROQ_MODEL || 'llama-3.3-70b-versatile',
        openrouterModel: env.OPENROUTER_MODEL || 'openrouter/free',
      },
    });

    return app.fetch(request);
  },
};
