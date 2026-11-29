# Torus

<p align="center">
  <img src="apps/web/public/logos/torus-mark-black.svg" alt="Torus mark" width="72" />
</p>

<p align="center">
  <strong>A voice shop assistant for an Indian kirana.</strong><br />
  Speak a sale, scan a supplier bill, sell the oldest stock first, and print a GST bill.<br />
  English, Hindi, and Marathi on every screen. No API key required to try it.
</p>

Torus is a shop counter you can install on a phone or computer. The person at the counter talks to it the way they talk to a helper: “2 Amul milk on Sharma ji’s account”, “what expires tomorrow”, “make the bill”. Behind that sentence, three small services update stock, the customer account, and the supplier order. The same shop runs as a Cloudflare Worker with D1, or as four Docker containers sharing one SQLite file.

---

## Try it

```bash
npm install
cp .env.example .env   # optional; blank keys are a full demo
npm run dev
```

Open **http://localhost:3001**. The API listens on **http://localhost:4000**. The first run builds the backend if `apps/api/dist` is missing, creates `data/shop.db`, and loads a sample shop: 30 products, 10 customers, 6 suppliers, and 14 days of sales.

Leave every key in `.env` empty. Speech uses the browser, and a built-in parser still writes real stock and bills. Add keys later when you want cloud speech, bill photos, or a stronger chat model.

| Surface | Address |
| --- | --- |
| Shop (Next.js) | http://localhost:3001 |
| API | http://localhost:4000 |
| Stock service | http://localhost:4001/mcp/inventory |
| Billing service | http://localhost:4002/mcp/billing |
| Restock service | http://localhost:4003/mcp/restock |
| Database | `data/shop.db` (SQLite WAL) |

`API_PORT` and `WEB_PORT` change the first two. Docker is a different layout: one gateway on **http://localhost:3000**.

---

## What the counter can do

| Screen | What it is for |
| --- | --- |
| Home | Sales this week, stock that expires soon, open customer orders, and a short watch list. |
| Ask Torus | Talk or type. The mic uses the shortcut saved in Settings. |
| Stock & batches | Products, batches, expiry, and a stock-count fix. Oldest stock sells first unless you pick a newer batch. |
| Sales & quotes | A quote, a confirmed order, then a GST bill. Confirming the order cuts stock. |
| GST bills | Price includes tax (0%, 5%, 18%, 40%), tax breakup, A4 print, email. |
| Customers | Khata (credit account), phone, and deals. Quiet customers with no balance are archived. |
| Restock | Low products grouped by supplier, ready to send. |
| Ledger | Cash, UPI, card, and bank, tied back to the bill. |
| Scan a bill | Photo of a supplier bill. Products are matched, or you create the missing one and pick a category so GST is right. |
| Barcode billing | Camera or barcode gun. Stock comes off the oldest batch and a GST bill is made. |
| Fridge watch | Fridge and freezer temperature, open door, dairy that can spoil. |
| Shop cameras | Which shelves people look at, and an alert if someone leaves without paying. |
| Employee log | Who is on shift, sign in and sign out. |
| Settings | Shop name, GSTIN, mic shortcut, theme, language, and the sample shop. |

Product names, customer names, batch codes, and amounts stay as written. Everything else on the screen can switch to Hindi or Marathi from the **Translate** button next to the logo. The choice is remembered on that device.

The words on the screen are the words a shopkeeper uses. “Sell this first” is the oldest batch. “Quote” is an order that is not billed yet. “Billed” means the GST bill exists. The database still stores the precise status (`quotation`, `confirmed`, `invoiced`) and the stock rule (`FEFO` or a newer-batch override).

---

## A sale, spoken

1. Hold the mic shortcut (Right Alt + Space, until you change it) and say the sale. Release to send. On a phone, tap the Ask Torus button.
2. Torus names the customer, the products, the batch, and the amount.
3. Confirm. Stock drops from the batch that expires first. The customer account and the ledger update together.
4. If the sentence was wrong, say “undo”. The last sale comes back off the books in one step.

Settings and the home mic show the same chord. “Hold …” means push-to-talk. “2× …” means double-tap. The language of speech follows the voice setting, not only the language of the screen.

You can do the same work without speaking: new quote, scan a barcode, or photograph a supplier bill.

---

## Languages

| Layer | Languages |
| --- | --- |
| Screens | English, Hindi, Marathi. Device language is used the first time, then the Translate button wins. |
| Voice reply | The same three, passed into the assistant with the screen language. |
| Heard speech | English, Hindi, Marathi, and mixed Hinglish, including shop units such as `paav`, `darjan`, `patta`, and `peti`. With a Sarvam key, more Indian languages are available for dictation. |
| Bill photos | Sarvam reads the bill first. Gemini Vision is the backup. Two sample bills work with no key. |

Emails, web addresses, product names, and codes are not translated.

---

## How it is built

```mermaid
flowchart LR
  Shop["Shop PWA<br/>apps/web"] -->|"/api and live updates"| API["Hono API<br/>apps/api"]
  API --> Models["Gemini, OpenRouter, Groq, Sarvam"]
  API --> Stock["Stock service"]
  API --> Bills["Billing service"]
  API --> Buy["Restock service"]
  Stock --> DB[("SQLite or D1")]
  Bills --> DB
  Buy --> DB
```

The shop never writes SQL. It calls the API. The API calls three MCP services over Streamable HTTP. Each service owns one job and the same database:

| Service | Job | Local URL |
| --- | --- | --- |
| `inventory_mcp` | Products, batches, stock moves, oldest-first deduction | `/mcp/inventory` |
| `billing_khata_mcp` | Sales, GST bills, customer balance, undo | `/mcp/billing` |
| `restock_mcp` | Suppliers and purchase drafts | `/mcp/restock` |

On your laptop, `npm run dev` starts all three plus the API and the Next.js app. In Docker they are four containers. On Cloudflare they run inside one Worker, and the static shop is served as assets. `/api/*` and `/mcp/*` hit the Worker first (`run_worker_first` in [wrangler.jsonc](wrangler.jsonc)).

```text
Torus/
├── apps/web/                 Next.js 15 shop. Static export in production.
├── apps/api/                 Hono gateway, voice, bills, and the Worker entry.
├── packages/mcp-inventory/   Stock tools
├── packages/mcp-billing/     Billing and khata tools
├── packages/mcp-restock/     Supplier tools
├── packages/db/              SqliteAdapter and D1Adapter
├── packages/shared/          GST rules, units, types
├── db/schema.sql             Tables for both SQLite and D1
├── db/seed.sql               The 30-product sample shop
└── tests/                    End-to-end shop flows
```

A live trace of those tool calls sits next to Settings (MCP Trace and MCP Topology). That view is for someone wiring the shop, not for the counter.

---

## Models, and running with none

Each reply says which model answered. If the chosen provider fails, Torus tries the next pool and records that switch. Keys are never sent back to the browser.

1. **Gemini** (`gemini-3.8-flash`, then smaller Gemini models) across `GEMINI_API_KEYS`.
2. **OpenRouter** free models across `OPENROUTER_API_KEYS`.
3. **Groq** (`llama-3.3-70b-versatile`) across `GROQ_API_KEYS`.
4. **Sarvam 105B**, only when the three above are missing or have failed, across `SARVAM_API_KEYS`.
5. **Built-in parser** (`torus-fast`) when nothing upstream answers. Sales, stock, and undo still commit.

A single `GEMINI_API_KEY` (and the same for the other providers) is added to that provider’s pool. Several keys can be comma-separated or one per line. Sarvam is also used for dictation, spoken replies, and reading bills when its key is set.

```bash
npx wrangler secret put GEMINI_API_KEYS
npx wrangler secret put OPENROUTER_API_KEYS
npx wrangler secret put GROQ_API_KEYS
npx wrangler secret put SARVAM_API_KEYS
npx wrangler secret put ADMIN_RESET_PIN
```

`ADMIN_RESET_PIN` guards three shop-data actions: empty the shop, load the sample again, and add sample rows without deleting what you created. The shop profile (name, address, GSTIN) is kept unless you ask to clear that too. Without a PIN, local demo reset still asks you to confirm.

---

## Deploy

### Docker

```bash
docker compose up --build
```

http://localhost:3000 serves the shop and the API. The three services share the volume `/data/shop.db`.

### Cloudflare Workers and D1

```bash
npx wrangler d1 create torus-db
# put the new database_id into wrangler.jsonc

npx wrangler d1 execute torus-db --remote --file=./db/schema.sql
npx wrangler d1 execute torus-db --remote --file=./db/seed.sql

npm run cf:deploy
```

`cf:deploy` exports the shop to `apps/web/out` and deploys the Worker. Put secrets on with `wrangler secret put` before you rely on cloud models.

### Phone or desktop install

The shop is a progressive web app. Use **Install app** in the menu. It opens from the home screen, bills full screen, and keeps the camera and the mic available.

---

## Checks

```bash
npm run build:backend   # shared, db, three services, API
npm run typecheck        # every workspace, including the shop
npm test                 # tests/*.test.mjs against the real services
```

The suite covers a spoken sale through stock and billing, GST on a bill, bill-photo matching, undo, the admin PIN, an empty shop that stays empty, and Hindi / Marathi copy. Some tests expect a tool call to fail on purpose and then roll the database back. Those lines in the API log are the assertion, not a broken run.

Node 22 or newer is enough for local dev. The Docker image is Node 24.

---

## GST, in short

Prices on the shelf are the customer price, tax included. Torus splits that price into the taxable amount, CGST, and SGST from the product category. Slabs used in the sample shop are 0%, 5%, 18%, and 40%. You can set the shop GSTIN in Settings; it prints on the bill. HSN stays on the bill as the tax code.
