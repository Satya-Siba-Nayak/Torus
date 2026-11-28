# Torus KiranaOS — Voice-First Indian Shop OS & Inventory Intelligence

A production-clean, dual-target (**Docker Compose** + **Cloudflare Workers Free**) monorepo for Indian retail & Kirana stores featuring a dark high-contrast minimalist fintech PWA, a Hono TypeScript orchestrator, and **three truly decoupled Streamable HTTP MCP servers** (`inventory_mcp`, `billing_khata_mcp`, `restock_mcp`) sharing one SQLite/D1 schema (`db/schema.sql`, `db/seed.sql`).

## Quick Start (Zero Keys Required)

### Option 1: Docker Compose (Port 3000, Zero `.env` Required)

```bash
docker compose up --build
```

Open **http://localhost:3000** — spins up 4 decoupled containers sharing a SQLite WAL database (`/data/shop.db`) pre-seeded with 20 Indian Kirana SKUs:
- `mcp-inventory` → `http://mcp-inventory:4001/mcp/inventory` (proxied at `/mcp/inventory`)
- `mcp-billing` → `http://mcp-billing:4002/mcp/billing` (proxied at `/mcp/billing`)
- `mcp-restock` → `http://mcp-restock:4003/mcp/restock` (proxied at `/mcp/restock`)
- `gateway` → `http://localhost:3000` (API orchestrator + Next.js static PWA + SSE Glass Box trace)

### Option 2: Cloudflare Workers Free (`wrangler deploy`)

Built with ultra-light **TypeScript/Hono + `@modelcontextprotocol/sdk`** (well within Cloudflare Workers Free's 10 ms CPU / 128 MB isolate memory cap) serving the static Next.js SPA via `ASSETS` (`run_worker_first: true`) and backed by **Cloudflare D1** using the exact same `db/schema.sql` and `db/seed.sql`:

```bash
# 1. Create a D1 database and paste its database_id into wrangler.jsonc
npx wrangler d1 create torus-kirana-db

# 2. Initialize schema & seed data
npx wrangler d1 execute torus-kirana-db --remote --file=./db/schema.sql
npx wrangler d1 execute torus-kirana-db --remote --file=./db/seed.sql

# 3. Build static SPA and deploy
npm run cf:deploy
```

## Architecture

```
Torus/
├── db/
│   ├── schema.sql                # Shared SQLite WAL + Cloudflare D1 schema
│   └── seed.sql                  # 20 Kirana SKUs, multi-batch perishables, dead stock, suppliers, Khata
├── packages/
│   ├── shared/                   # Domain types, Hinglish/Indian unit normalizer (paav/darjan/patta/peti)
│   ├── db/                       # Thin DbAdapter: SqliteAdapter (Node 24 WAL) & D1Adapter (Workers D1)
│   ├── mcp-inventory/            # Decoupled Streamable HTTP MCP server (/mcp/inventory)
│   ├── mcp-billing/              # Decoupled Streamable HTTP MCP server (/mcp/billing)
│   └── mcp-restock/              # Decoupled Streamable HTTP MCP server (/mcp/restock)
├── apps/
│   ├── api/                      # Hono orchestrator, SSE Glass Box trace bus, AI adapters, Docker & Worker entrypoints
│   └── web/                      # Next.js 15 App Router static PWA (Tailwind dark fintech UI + 2 sample bills)
├── docker-compose.yml            # 4-container zero-key stack exposing port 3000
├── Dockerfile                    # Multi-stage Node 24 build
└── wrangler.jsonc                # Cloudflare Workers Free + D1 + ASSETS config
```

## Dual-Mode AI Pipeline

- **Zero-Key Demo Mode (Default)**: Browser Web Speech API (`hi-IN`), 4 clickable Hinglish preset chips, 2 bundled wholesale bill images, Browser SpeechSynthesis TTS, and a deterministic Hinglish intent-and-unit parser — still invokes all 3 real MCP servers over Streamable HTTP and mutates SQLite!
- **Live AI Mode (Optional Keys via `.env` or in-UI Settings modal)**:
  - **Sarvam AI**: `Sarvam Dictate` STT (with live custom vocabulary injected from SQLite SKUs & Khata customers), `Bulbul v4 Flash` TTS for Morning Galla Briefings, and `Sarvam Extract` for supplier bill photo OCR.
  - **LLM Orchestrator**: `gemini-3.8-flash` tool-calling orchestrator with automatic **Groq** fallback.

## Core Workflows

1. **Messy Hinglish Voice Billing & FEFO Deduction**: Supports colloquial units (`paav`, `darjan`, `patta`, `peti`), mid-sentence self-corrections (`"teen nahi do"`), automatic FEFO batch deduction with spoken newest-batch override (`"aaj wala doodh"`), 1-second confirmation card with amber review highlights, and spoken `"Last entry undo kar do"` atomic rollback.
2. **Supplier Bill Camera / Upload OCR**: Upload a photo or click one of the 2 bundled wholesale bills to parse dated batches with default shelf-life rules and amber flags before committing via `inventory_mcp`.
3. **Morning Galla Briefing (`"Aaj kya dhyan rakhna hai?"`)**: Surfaces batches expiring tomorrow, low-stock items, and 30-day dead stock with TTS audio playback.
4. **1-Command WhatsApp Restock**: Generates supplier-grouped Hinglish WhatsApp orders with copy & `wa.me` launch links via `restock_mcp`.
5. **Glass Box MCP Trace Drawer**: Real-time SSE drawer showing every MCP server invoked, tool name, JSON arguments, SQLite before/after diffs, and latency in milliseconds, plus one-click **Reset Demo Data**.
