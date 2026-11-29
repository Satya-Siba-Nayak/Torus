# Torus OS — Voice-First Retail Operations & Inventory Intelligence

Torus OS is a production-ready, dual-target (**Cloudflare Workers Free + D1** and **Docker Compose + SQLite WAL**) retail operations platform. It pairs an installable PWA featuring an **adaptive Light & Dark theme (Light default with instant toggle)** with a modular Hono TypeScript orchestrator and **three decoupled Streamable HTTP MCP servers** (`inventory_mcp`, `billing_khata_mcp`, `restock_mcp`) backed by a unified SQL schema ([db/schema.sql](db/schema.sql), [db/seed.sql](db/seed.sql)).

---

## Core Capabilities

- **Multilingual Voice & Conversational Operations**: Understands and replies naturally in English, Hindi, Marathi, Tamil, Telugu, Bengali, Gujarati, Kannada, Malayalam, Punjabi, and mixed-script speech. Supports mid-sentence quantity/unit corrections, colloquial retail pack/weight normalization (`paav`, `darjan`, `patta`, `peti`), stock/SKU/supplier creation, and one-command atomic rollback.
- **Three Decoupled Streamable HTTP MCP Servers & Interactive Playground**: Real `@modelcontextprotocol/sdk` servers (`inventory_mcp`, `billing_khata_mcp`, `restock_mcp`) connected over Streamable HTTP with an in-process Worker dispatcher, standalone Docker containers, and a live MCP Tool Playground (`/api/system/invoke-mcp`).
- **Multimodal Vision OCR & Document Scanner**: Uses **Sarvam Vision 2.1 Document AI** first (purpose-built for Indian handwritten bills, tables, and 22 Indian languages + English) with automatic **Google Gemini Vision** fallback and deterministic demo samples—extracting expiry dates (`DD/MM/YYYY`, `MM/YYYY`, `Best before`), creating missing SKUs, and suggesting follow-up Assistant commands.
- **FEFO Batch Inventory & Perishables Intelligence**: First-Expired-First-Out deduction by default with explicit fresh-batch override when requested, plus automated Daily Store Briefings surfacing tomorrow-expiring batches, low-stock SKUs, and 30-day stagnant inventory.
- **India CBIC GST 2.0 MRP-Inclusive Invoicing & A4 PDF Bills**: Category-aware HSN and GST slab extraction (`0%`, `5%`, `18%`, `40%`) directly from retail MRP with exact CGST + SGST breakdown, custom store profile/GSTIN persistence, and printable tax invoices.
- **QR & Barcode POS Auto-Billing**: Scan EAN-13 or SKU codes to deduct FEFO inventory, record Cash/UPI/Credit transactions, and issue paid or posted GST invoices in one flow.
- **CRM, Sales Orders & Supplier Restock**: End-to-end customer ledger management, pipeline deal tracking, quotation → confirmed order → invoice workflow, supplier-grouped WhatsApp restock drafts, and supplier bill OCR batch ingestion.
- **Marketplace Operations Add-ons & Live Traceability**: Cold-chain refrigerator sensor monitoring, staff attendance punch board, camera zone alert snapshots, and a real-time SSE Glass Box MCP trace drawer.
- **Installable PWA & Zero-Key Demo Mode**: Runs out of the box with zero API keys via Web Speech API and the built-in deterministic parser while still executing all three MCP servers and database transactions.

---

## Architecture

```mermaid
flowchart LR
  PWA["Next.js 15 Static PWA (apps/web)"] -->|"HTTPS /api/* & SSE"| GW["Hono API Orchestrator (apps/api)"]
  GW -->|"Multi-Key Failover Ladder"| AI["Gemini / OpenRouter / Groq / Sarvam 105B"]
  GW -->|"Streamable HTTP"| INV["inventory_mcp (/mcp/inventory)"]
  GW -->|"Streamable HTTP"| BILL["billing_khata_mcp (/mcp/billing)"]
  GW -->|"Streamable HTTP"| RST["restock_mcp (/mcp/restock)"]
  INV --> DB[("SQLite WAL / Cloudflare D1")]
  BILL --> DB
  RST --> DB
```

### Repository Structure

```text
Torus/
├── db/
│   ├── schema.sql                # Unified SQLite WAL + Cloudflare D1 schema
│   └── seed.sql                  # 30 seeded retail SKUs across 4 GST slabs, 6 suppliers, 10 customers, 14-day tx showcase
├── packages/
│   ├── shared/                   # Domain types, GST 2.0 rules, Indian unit normalizer, telemetry contracts
│   ├── db/                       # DbAdapter abstraction: SqliteAdapter (Node 24 WAL) & D1Adapter (Workers D1)
│   ├── mcp-inventory/            # Streamable HTTP MCP server (/mcp/inventory)
│   ├── mcp-billing/              # Streamable HTTP MCP server (/mcp/billing)
│   └── mcp-restock/              # Streamable HTTP MCP server (/mcp/restock)
├── apps/
│   ├── api/
│   │   └── src/
│   │       ├── ai/
│   │       │   ├── key-pool.ts   # Dynamic 1..N key parser, random rotation & safe failure redaction
│   │       │   ├── llm.ts        # Multilingual tool-calling ladder + Sarvam 105B failover + telemetry
│   │       │   ├── sarvam.ts     # Sarvam Dictate STT, Bulbul v4 Flash TTS & Extract OCR with key rotation
│   │       │   ├── bill-ocr.ts   # Multimodal Gemini Vision OCR, expiry normalizer & sample bills
│   │       │   └── hinglish-parser.ts # Zero-key deterministic fallback command parser
│   │       ├── routes/           # Modular Hono sub-routers (context, mcp, voice, inventory, crm, sales-invoicing, addons, system)
│   │       ├── addons/           # Store ops (fridges, staff) & camera alert modules
│   │       ├── app.ts            # Thin Hono composer with security headers & sanitized error handling
│   │       ├── worker.ts         # Reusable module-scope Cloudflare Workers entrypoint
│   │       └── server.ts         # Node 24 gateway entrypoint
│   └── web/                      # Next.js 15 App Router static PWA
├── tests/
│   └── e2e.test.mjs              # End-to-end MCP workflow, key-pool rotation & failover test suite
├── docker-compose.yml            # 4-container zero-key stack exposing port 3000
├── Dockerfile                    # Multi-stage Node 24 build
└── wrangler.jsonc                # Cloudflare Workers Free + D1 + ASSETS (run_worker_first: ["/api/*", "/mcp/*"])
```

---

## Multi-Key AI Failover & Rotation Setup

Torus OS supports **dynamic `1..N` key pools** per provider (`0`, `1`, `2`, `3`, or `N` keys). Keys can be provided as comma-separated or newline-separated strings in environment secrets or per-request headers.

### Provider Escalation Ladder

1. **Google Gemini Free Tier** (`gemini-3.8-flash` → `gemini-3.6-flash` → `gemini-3.5-flash-lite`) — rotates across all keys in `GEMINI_API_KEYS` before escalating.
2. **OpenRouter Free Pool** (`openrouter/free`, `nvidia/nemotron-3.5-lightning:free`, `nvidia/nemotron-3-ultra-550b-a55b:free`, `google/gemma-4-31b-it:free`) — rotates across all keys in `OPENROUTER_API_KEYS`.
3. **Groq Pool** (`llama-3.3-70b-versatile`) — rotates across all keys in `GROQ_API_KEYS`.
4. **Sarvam 105B Worst-Case Paid Fallback** (`sarvam-105b` → `sarvam-105b-conversations`) — **invoked only when Gemini, OpenRouter, and Groq are all unconfigured or fail**, rotating across `SARVAM_API_KEYS`.
5. **Built-in Deterministic Engine** (`torus-fast`) — guarantees instant zero-downtime operation even if every upstream provider is unreachable.

Every `/api/voice/command` response includes a structured `modelTelemetry` payload (`providerUsed`, `modelUsed`, `keySlot`, `didFailover`, `failoverSummary`, and per-attempt `attempts` with latency and status) without ever exposing raw API keys.

### Configuring Server Secrets

**Cloudflare Workers (`wrangler secret put`)**:

```bash
# Single key or comma-separated pool (e.g., key1,key2,key3)
npx wrangler secret put GEMINI_API_KEYS
npx wrangler secret put OPENROUTER_API_KEYS
npx wrangler secret put GROQ_API_KEYS
npx wrangler secret put SARVAM_API_KEYS

# Optional Admin PIN protecting Wipe Database, Seed / Reset Demo Data, and Top-Up endpoints
npx wrangler secret put ADMIN_RESET_PIN
```

Singular secrets (`GEMINI_API_KEY`, `OPENROUTER_API_KEY`, `GROQ_API_KEY`, `SARVAM_API_KEY`) are also automatically merged into each provider's pool if present.

**Docker / Node.js (`.env`)**:

Populate `GEMINI_API_KEYS`, `OPENROUTER_API_KEYS`, `GROQ_API_KEYS`, `SARVAM_API_KEYS`, and optionally `ADMIN_RESET_PIN` in `.env` (see [.env.example](.env.example)), or leave them blank to run in Zero-Key Demo Mode.

### Database Management Endpoints (PIN-Protected)

- `POST /api/admin/database/wipe` — Intentionally wipes operational data (`store_state = 'wiped'`, preserving `shop_profile` by default unless `wipeShopProfile: true`) so refreshes and MCP calls keep the store empty without auto-reseeding.
- `POST /api/admin/database/seed` — Supports `mode: 'reset'` (restores the full 30-SKU, 6-supplier, 10-customer, 14-day showcase baseline) or `mode: 'topup'` (additively inserts missing showcase records without removing user-created items).
- `POST /api/demo/reset` — Resets demo data (enforcing `ADMIN_RESET_PIN` whenever configured on the server).

---

## Dual-Target Deployment

### Target 1: Cloudflare Workers Free + D1

Static SPA assets are served directly at the edge via `ASSETS`, while `run_worker_first: ["/api/*", "/mcp/*"]` in [wrangler.jsonc](wrangler.jsonc) routes only API and MCP traffic through the reusable module-scope Worker router in [apps/api/src/worker.ts](apps/api/src/worker.ts).

```bash
# 1. Create a D1 database and update database_id in wrangler.jsonc
npx wrangler d1 create torus-db

# 2. Initialize schema and seed data on remote D1
npx wrangler d1 execute torus-db --remote --file=./db/schema.sql
npx wrangler d1 execute torus-db --remote --file=./db/seed.sql

# 3. Build static web export and deploy
npm run cf:deploy
```

### Target 2: Docker Compose (4 Decoupled Containers)

```bash
docker compose up --build
```

Open **http://localhost:3000** to access the unified gateway and PWA alongside three independent MCP service containers sharing a SQLite WAL volume (`/data/shop.db`):

- `mcp-inventory` → `http://mcp-inventory:4001/mcp/inventory` (proxied at `/mcp/inventory`)
- `mcp-billing` → `http://mcp-billing:4002/mcp/billing` (proxied at `/mcp/billing`)
- `mcp-restock` → `http://mcp-restock:4003/mcp/restock` (proxied at `/mcp/restock`)
- `gateway` → `http://localhost:3000` (API orchestrator + Next.js static PWA + SSE trace stream)

---

## Local Development & Verification

```bash
# Install workspace dependencies
npm install

# Run API gateway + Next.js dev server concurrently
npm run dev

# Build all backend workspaces, typecheck, and run the E2E suite
npm run build:backend
npm --workspace=@torus/api run typecheck
npm test
```
