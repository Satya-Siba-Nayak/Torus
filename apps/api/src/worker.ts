import { D1Adapter, type D1DatabaseLike } from '@torus/db';
import type { RuntimeAiSettings } from '@torus/shared';
import { parseKeyPool } from './ai/key-pool.js';
import { createApp } from './app.js';

export interface WorkerEnv {
  DB?: D1DatabaseLike;
  ASSETS?: { fetch(request: Request): Promise<Response> };
  SARVAM_API_KEY?: string;
  SARVAM_API_KEYS?: string;
  GEMINI_API_KEY?: string;
  GEMINI_API_KEYS?: string;
  GROQ_API_KEY?: string;
  GROQ_API_KEYS?: string;
  OPENROUTER_API_KEY?: string;
  OPENROUTER_API_KEYS?: string;
  GEMINI_MODEL?: string;
  GROQ_MODEL?: string;
  OPENROUTER_MODEL?: string;
  PREFERRED_PROVIDER?: string;
  HIDE_KEY_SETTINGS?: string;
  ADMIN_RESET_PIN?: string;
}

const VALID_PROVIDERS = new Set(['auto', 'gemini', 'groq', 'openrouter', 'sarvam']);

function buildEnvSettings(env: WorkerEnv): RuntimeAiSettings {
  const sarvamApiKeys = parseKeyPool(env.SARVAM_API_KEYS, env.SARVAM_API_KEY);
  const geminiApiKeys = parseKeyPool(env.GEMINI_API_KEYS, env.GEMINI_API_KEY);
  const groqApiKeys = parseKeyPool(env.GROQ_API_KEYS, env.GROQ_API_KEY);
  const openrouterApiKeys = parseKeyPool(env.OPENROUTER_API_KEYS, env.OPENROUTER_API_KEY);

  const pref = env.PREFERRED_PROVIDER?.trim();
  const preferredProvider =
    pref && VALID_PROVIDERS.has(pref)
      ? (pref as RuntimeAiSettings['preferredProvider'])
      : undefined;

  return {
    sarvamApiKey: sarvamApiKeys[0],
    geminiApiKey: geminiApiKeys[0],
    groqApiKey: groqApiKeys[0],
    openrouterApiKey: openrouterApiKeys[0],
    sarvamApiKeys,
    geminiApiKeys,
    groqApiKeys,
    openrouterApiKeys,
    geminiModel: env.GEMINI_MODEL || 'gemini-3.8-flash',
    groqModel: env.GROQ_MODEL || 'llama-3.3-70b-versatile',
    openrouterModel: env.OPENROUTER_MODEL || 'openrouter/free',
    preferredProvider,
    hideKeySettings: env.HIDE_KEY_SETTINGS === 'true' || env.HIDE_KEY_SETTINGS === '1',
    adminResetPin: env.ADMIN_RESET_PIN?.trim() || undefined,
  };
}

// Instantiate the Hono router once at module scope; per-request DB & envSettings flow via c.env.
const apiApp = createApp({
  getDb: (c) => {
    const db = c?.env?.db;
    if (!db) {
      throw new Error('Database adapter unavailable in worker context');
    }
    return db;
  },
  getEnvSettings: (c) => c?.env?.envSettings,
  mcpConfig: {
    useInProcessWorkerDispatch: true,
  },
});

export default {
  async fetch(request: Request, env: WorkerEnv, execCtx?: unknown): Promise<Response> {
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
    const envSettings = buildEnvSettings(env);
    return apiApp.fetch(
      request,
      { db, envSettings },
      execCtx as Parameters<typeof apiApp.fetch>[2]
    );
  },
};
