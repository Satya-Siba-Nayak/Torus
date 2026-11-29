# Torus

<p align="center">
  <img src="apps/web/public/logos/torus-mark-black.svg" alt="Torus mark" width="72" />
</p>

<p align="center">
  <strong>A voice counter for an Indian kirana.</strong><br />
  One spoken sentence updates the batch that expires first, the customer’s khata, a GST bill, and a WhatsApp reorder draft.<br />
  English, Hindi, and Marathi on every screen. No API key required to try it.
</p>

<p align="center">
  <a href="https://torus.satya-nayak.dev/"><strong>Try the live shop → torus.satya-nayak.dev</strong></a>
</p>

This page is the pitch and the runbook. Every claim is written as a sentence, so it still holds if you only read the words.

---

## The problem

A neighbourhood shopkeeper bills with their hands full. They are weighing rice, taking cash, and answering the next customer. The sale itself is a sentence: “Sharma ji ko do Amul doodh, khate mein likh do.”

The tools already on that phone split the sentence into four jobs, and each job lives in a different app.

Khatabook and OkCredit remember who owes money. They do not know which milk expires tomorrow, or which shelf is empty. Vyapar and Tally can raise a GST bill. They ask for a keyboard and an accounting menu while a queue is standing at the counter. A handwritten khata and a supplier voice note cover the rest. None of these update stock, credit, tax, and the reorder together.

Torus is that one sentence, written into the books.

---

## Who it is for

The user is the owner standing at the counter of a kirana or a small minimart, and the helper who bills while the owner is in the godown. A typical shop carries a few hundred to a couple of thousand products. The rush is the evening hour, the language is mixed, and the internet is a phone hotspot.

The first shops are one neighbourhood cluster. How that grows is under [How the first shops hear about it](#how-the-first-shops-hear-about-it).

---

## What one sentence does

Say this, or type it, on Ask Torus. It is the sentence the test suite runs:

> Sharma ji ko teen nahi do aaj wala Amul doodh aur ek darjan ande khate mein likh do

Torus does four writes from that sentence.

1. It hears the correction. “Teen nahi do” keeps 2 and drops 3.
2. It sells today’s milk, not the pouch that expires first, because the speaker said “aaj wala”. Every other product still leaves from the oldest batch.
3. It turns “ek darjan” into 12 eggs.
4. It books the sale to Sharma ji’s khata, because the sentence named him and said “khate mein”.

Stock, the customer balance, and the ledger move together. Say “Last entry undo kar do” and that whole entry comes back off the books in one step. The same work can be done without speaking: a quote on the sales screen, a barcode, or a photo of a supplier bill.

The screen then shows what it assumed. If a pack size was guessed, or a khata was inferred because a name was spoken without the word “cash”, the note is amber. The shopkeeper can undo before the next customer steps up.

---

## What works today, and what is a preview

The product is two buckets. The first bucket is the daily counter. The second bucket is a set of previews for a larger minimart. They are installed from the same add-on shelf so a kirana can leave them off.

### Core daily engine

These paths write the real shop database. They run with no API key.

| Job | What actually happens |
| --- | --- |
| Voice billing | A sentence becomes a cash, UPI, or khata sale. The built-in parser does this with no model. |
| Customer credit | Khata balance, a repayment (“200 rupay jama kiye”), and a limit on the customer. |
| Expiry-first stock | Each product has batches. The oldest batch sells first. “Aaj wala” picks the newest batch and says so. |
| GST bill | Shelf price includes tax. Torus splits taxable value, CGST, and SGST. The bill prints on A4. |
| Supplier bill photo | Lines are matched to products, or a missing product is created with a category so the tax slab is right. Two sample bills run with no key. |
| WhatsApp restock | Low products are grouped by supplier into a message and a `wa.me` link. The shopkeeper sends it. Torus does not post to WhatsApp by itself. |
| Barcode billing | Camera or a barcode gun. Stock leaves the oldest batch and a GST bill is made. This one is real, and it lives on the add-on shelf because a shop turns it on. |

### Optional store add-ons

These three are previews. The screens work. The hardware does not.

| Add-on | What you are looking at |
| --- | --- |
| Shop cameras | A labelled demo replay of an aisle, a counter, and a door. The only live join is a check against recent bills: a walk-out alert names a product, and Torus looks for a matching sale. There is no shop camera connected. |
| Fridge watch | Sample chillers and a deep freezer, with temperatures and an open-door flag stored in the database. There is no probe. |
| Employee log | Sample staff, and a sign-in / sign-out that does write a row. There is no biometric device and no staff login. |

A judge who opens Cameras or Fridge watch is looking at a plug-in preview for a larger store, not at the product we would put on a kirana counter tomorrow. The counter does not need them.

---

## Why a shopkeeper would switch

Khatabook and OkCredit answer one question: who owes money. They are good at that question. They do not know the pouch of milk that expires in the morning, the atta that is below the reorder line, or the GST split on a printed bill.

Vyapar and Tally answer the accountant’s question. They need typing, menus, and time the counter does not have while someone is holding a bag of rice.

Torus answers the sentence the shopkeeper already says. That sentence is the whole loop: oldest stock out, credit updated, tax bill ready, supplier list drafted. The shopkeeper does not leave Khatabook because of a new report. They leave it because the evening rush stops requiring a second app and a notebook.

---

## A noisy counter

Indian shops are loud. Fans, traffic, and two conversations at once. Shopkeepers also change the quantity halfway through the sentence, and they use shop units rather than kilograms.

Three safeguards are in the code.

**The shop’s own names are the vocabulary.** Before a sentence is understood, Torus loads the product list, the Hinglish aliases on each product (`amul doodh`, `taaza doodh`), and the customer names and aliases (`Sharma ji`, `sharmaji`). The model sees that list. The key-free parser matches against it. When a Sarvam key is set, those names are also sent as keyterms to Sarvam Dictate, up to 45 terms, so a local brand is a hint to the speech engine and not a guess from a general dictionary.

**Shop units and mid-sentence corrections are parsed, not hoped for.** With no model at all, the built-in parser understands `paav` (250 g), `darjan` (12), `patta` (the product’s strip size, or 10 if unset), and `peti` (the product’s carton size, or 12 if unset). A guessed pack size is flagged. It also rewrites the sentence before it bills: “teen nahi do”, “kilo nahi paav”, and “nahi nahi …” followed by the real order. Hindi number words (`ek`, `do`, `paanch`) count as numbers.

**The mic is push-to-talk.** The default chord is hold Right Alt + Space. It is the same chord on the home mic and in Settings, and it can be changed. On a phone, tap the mic. Street noise does not keep the mic open. One undo command reverses the last entry.

The screens are English, Hindi, and Marathi. The choice is remembered on the device. Product names, customer names, batch codes, and amounts stay as written. The assistant is instructed to follow the speaker in English, Hindi, Marathi, Tamil, Telugu, Bengali, Gujarati, Kannada, Malayalam, Punjabi, and mixed Hinglish. That instruction is for the model. The key-free parser is built for the Hinglish a counter actually speaks. Sarvam dictation, when a key is present, is called in `en-IN`, `hi-IN`, or `mr-IN` to match the screen.

---

## When the AI gets expensive, or goes down

Torus does not have one vendor. Understanding a sentence walks a ladder. Each reply names the model that answered, and a switch is written into the trace.

Default order, with no provider pinned in Settings:

1. **Gemini**, free-tier tool models (`gemini-3.8-flash`, then `gemini-3.6-flash`, then `gemini-3.5-flash-lite`), across every key in `GEMINI_API_KEYS`.
2. **OpenRouter**, free models (`openrouter/free` and the other free tool models in the pool), across `OPENROUTER_API_KEYS`.
3. **Groq**, `llama-3.3-70b-versatile`, across `GROQ_API_KEYS`.
4. **Sarvam 105B**, only after the three above are missing or have failed, across `SARVAM_API_KEYS`.
5. **Torus Fast**, a built-in parser in this repo. It costs nothing and does not call the network. Sales, khata, stock, restock drafts, and undo still commit.

Several keys for one provider can be comma-separated or one per line. Each call starts at a random key in that pool, then walks the rest if a key is rejected, out of quota, or rate-limited. The trace shows `Key #2/3`, never the key itself. If you pin a provider in Settings, that provider is tried first. Sarvam stays last unless you pin it there.

On the public shop, [torus.satya-nayak.dev](https://torus.satya-nayak.dev/), you still do not paste a key. That site is a Cloudflare Worker and a D1 database. The Worker holds the team’s keys as secrets and rotates them: several Gemini keys, several Groq keys, and several Sarvam keys, so one teammate’s free-tier limit does not stop the counter during a demo. OpenRouter uses the same rotation when `OPENROUTER_API_KEYS` is set on the Worker. The browser never receives a key. If every live model fails, Torus Fast still writes the sale. A local Docker run with every secret empty does the same, on Torus Fast from the first sentence.

Speech and bill photos have their own ladders.

- **Hearing.** With no Sarvam key, the browser’s speech engine turns voice into text and Torus Fast books the sale. With a Sarvam key, the mic records audio and Sarvam Dictate transcribes it, using the shop’s names as keyterms. If that call fails, the screen says so. Type the same sentence, or clear the key and use the browser engine. The books do not depend on Sarvam.
- **Reading a bill.** Sarvam Extract is tried first. If it fails and a Gemini key exists, Gemini Vision reads the photo. With neither key, two sample wholesaler bills still run the match-and-create flow. A barcode or a typed line always works.
- **Speaking back.** Sarvam Bulbul when a key is set. Otherwise the browser speaks.

Hosting follows the same idea. The public shop is the Worker above. A shop can also run as four Docker containers and one SQLite file on a computer in the shop, with no cloud bill per sale and no keys at all. If a model vendor raises prices or closes a free plan, the ladder steps down. The last step does not have a price.

---

## When the internet drops

Two different “offline” stories are easy to mix up. Only one of them is true today.

**On the shop computer, the whole product is local.** `docker compose up --build` starts the counter, the API, and the three services against one SQLite file on that machine. No Gemini, no Cloudflare, no account. A 4G drop does not touch a sale that never left the shop.

**On the phone, the screen can open and the sale cannot.** The app is a progressive web app. Install it from the menu and it opens full screen from the home screen. The service worker keeps the shell and pages it has already loaded. It deliberately does not cache `/api` or `/mcp`. Saving a sale, changing stock, or running a voice command still needs the server.

The next step on the phone is a local queue: sales and stock edits sit on the device during a dead hour and sync when the hotspot returns. That queue is not in this build. We would rather say that than imply a shop can bill through an airplane-mode browser today.

---

## Day one, without typing the catalog

A kirana will not type 1,000 names, prices, tax rates, and expiry dates. The catalog is meant to arrive the way stock already arrives.

1. Photograph the wholesaler bill the shop already receives. Torus reads the lines, matches them to products, and creates the ones that are missing. The category sets the GST slab and the HSN. Expiry on the line becomes the batch.
2. On [torus.satya-nayak.dev](https://torus.satya-nayak.dev/) a real photo uses the Worker’s Sarvam key, then Gemini, with nothing to paste. On a local run with both keys empty, open the two sample bills (a staples bill and a dairy bill) and walk the same confirm-or-create steps.
3. Anything the bills miss is added in the act of selling. A voice line can create a product (“add 20 packs of Good Day at ₹20”). A barcode scan does the same from the pack in hand.

The sample shop you get on first run is a shortcut for reviewers: 30 products, 10 customers, 6 suppliers, and 14 days of sales. A real shop starts from its own bills, or from an empty shop. Settings can wipe the sample. An admin PIN, if you set one, guards that wipe.

---

## One shop in this build. Accounts come next.

There is no login screen. That is a choice for this round, so a reviewer can open every screen immediately. The database is one shop: one SQLite file locally, or one D1 database on Cloudflare.

An optional `ADMIN_RESET_PIN` guards three dangerous actions: emptying the shop, loading the sample again, and adding sample rows on top of real ones. The shop profile (name, address, GSTIN) is kept unless you ask to clear that too. Without a PIN, a local reset still asks you to confirm.

For a real launch the split is small, because the data is already one shop per database.

- Each store gets its own database. Nothing in the schema assumes two shops share stock or khata.
- Phone OTP is the login. Shopkeepers already live on a phone number.
- Two roles. The owner sees profit, the wipe, and settings. The counter helper can bill and check stock, and cannot wipe the shop or open the profit numbers.

The Glass Box, next to Settings, is already the trust layer. It lists each tool call the assistant made, which service wrote it, and whether a model failed over. The owner can see what the voice did. It is a trace of those actions, not yet a staff permission system.

---

## How the first shops hear about it

Kirana owners do not install business software from an ad. The way in is a counter we can stand at, and a distributor who already visits that street.

1. **One cluster, on foot.** 15 to 25 busy kirana stores in one neighbourhood, starting in Pune, where the sample shop is already set. The goal of the pilot is a daily habit: the evening bill spoken, the morning expiry list opened, the supplier message actually sent. Feedback from those counters decides what the phone queue and the roles need to be.
2. **The distributor, who already has the route.** A wholesaler supplying 50 to 200 shops currently gets a voice note or a handwritten list. Torus sends a clean, supplier-grouped WhatsApp draft: product, quantity, the shop. That is a reason for the distributor to introduce the counter to the shops on their beat. The distributor is the channel. The shop is the user.
3. **The bill the customer already receives.** A digital receipt and a khata reminder carry a one-line footer. The next shop hears about it from a customer or from the shop next door, not from an ad.

The pilot is a success when those 15 to 25 shops bill on it most evenings without a founder in the shop. Growth before that is a story, not a business.

---

## Start it

### On the web

Open **[https://torus.satya-nayak.dev/](https://torus.satya-nayak.dev/)**. That is the deployed shop. Leave every key field empty. The Cloudflare Worker already holds the team’s Gemini, Groq, and Sarvam keys and rotates through them, so speech, bill photos, and the assistant run for a visitor who brought nothing. If those providers fail, Torus Fast still writes the sale.

### Docker, one command

This is the setup a reviewer should use when they clone the repo. The app starts with no secrets. Leave every key blank. Speech uses the browser, bill photos use the two sample bills, and Torus Fast still writes real stock and real bills. The published port is the shop, not a default server page.

```bash
docker compose up --build
```

Open **http://localhost:3000**. The gateway serves the shop and the API. Three services share the volume `/data/shop.db`.

`docker-compose.yml` maps `3000:3000`. No `.env` file is required. Keys in the environment are optional and default to empty.

### On your machine, for development

```bash
npm install
cp .env.example .env   # optional; blank keys are a full demo
npm run dev
```

Open **http://localhost:3001**. The API listens on **http://localhost:4000**. The first run builds the backend if `apps/api/dist` is missing, creates `data/shop.db`, and loads the sample shop.

| Surface | Address |
| --- | --- |
| Shop (Next.js) | http://localhost:3001 |
| API | http://localhost:4000 |
| Stock service | http://localhost:4001/mcp/inventory |
| Billing service | http://localhost:4002/mcp/billing |
| Restock service | http://localhost:4003/mcp/restock |
| Database | `data/shop.db` (SQLite WAL) |

`API_PORT` and `WEB_PORT` change the first two. Docker stays on port 3000.

Node 22 or newer is enough for local dev. The Docker image is Node 24.

### Screens

| Screen | What it is for |
| --- | --- |
| Home | Sales this week, stock that expires soon, open customer balances, and a short watch list. |
| Ask Torus | Talk or type. The mic uses the shortcut saved in Settings. |
| Stock & batches | Products, batches, expiry, and a stock-count fix. Oldest stock sells first unless you pick a newer batch. |
| Sales & quotes | A quote, a confirmed order, then a GST bill. Confirming the order cuts stock. |
| GST bills | Price includes tax (0%, 5%, 18%, 40%), tax breakup, A4 print, email. |
| Customers | Khata, phone, and deals. Quiet customers with no balance can be archived. |
| Restock | Low products grouped by supplier, ready to send on WhatsApp. |
| Ledger | Cash, UPI, card, and bank, tied back to the bill. |
| Scan a bill | Photo of a supplier bill. Match a product, or create it and pick a category. |
| Barcode billing | Camera or barcode gun. Oldest batch out, GST bill made. |
| Fridge watch | Preview. Sample temperatures, open door, dairy that can spoil. |
| Shop cameras | Preview. Demo replay of shelf attention and a walk-out alert. |
| Employee log | Preview. Sample staff, sign in and sign out. |
| Settings | Shop name, GSTIN, mic shortcut, theme, language, and the sample shop. |

The words on the screen are the words a shopkeeper uses. “Sell this first” is the oldest batch. “Quote” is an order that is not billed yet. “Billed” means the GST bill exists. The database still stores the precise status (`quotation`, `confirmed`, `invoiced`) and the stock rule (`FEFO` or a newer-batch override).

---

## How it is built

```mermaid
flowchart LR
  Shop["Shop PWA<br/>apps/web"] -->|"/api and live updates"| API["Hono API<br/>apps/api"]
  API --> Models["Gemini, OpenRouter, Groq, Sarvam"]
  API --> Fast["Torus Fast parser"]
  API --> Stock["Stock service"]
  API --> Bills["Billing service"]
  API --> Buy["Restock service"]
  Stock --> DB[("SQLite or D1")]
  Bills --> DB
  Buy --> DB
```

The shop never writes SQL. It calls the API. The API calls three MCP services over Streamable HTTP. Each service owns one job and the same database. On your laptop, `npm run dev` starts all three plus the API and the Next.js app. In Docker they are four containers. On Cloudflare they run inside one Worker, and the static shop is served as assets. `/api/*` and `/mcp/*` hit the Worker first (`run_worker_first` in [wrangler.jsonc](wrangler.jsonc)).

| Service | Job | Local URL |
| --- | --- | --- |
| `inventory_mcp` | Products, batches, stock moves, oldest-first deduction | `/mcp/inventory` |
| `billing_khata_mcp` | Sales, GST bills, customer balance, undo | `/mcp/billing` |
| `restock_mcp` | Suppliers and purchase drafts | `/mcp/restock` |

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

### Cloudflare Workers and D1

```bash
npx wrangler d1 create torus-db
# put the new database_id into wrangler.jsonc

npx wrangler d1 execute torus-db --remote --file=./db/schema.sql
npx wrangler d1 execute torus-db --remote --file=./db/seed.sql

npm run cf:deploy
```

`cf:deploy` exports the shop to `apps/web/out` and deploys the Worker. Put secrets on with `wrangler secret put` before you rely on cloud models. The shop still boots if you skip that step.

```bash
npx wrangler secret put GEMINI_API_KEYS
npx wrangler secret put OPENROUTER_API_KEYS
npx wrangler secret put GROQ_API_KEYS
npx wrangler secret put SARVAM_API_KEYS
npx wrangler secret put ADMIN_RESET_PIN
```

### Checks

```bash
npm run build:backend   # shared, db, three services, API
npm run typecheck        # every workspace, including the shop
npm test                 # tests/*.test.mjs against the real services
```

The suite covers a spoken sale through stock and billing, the mid-sentence correction, the newest-batch override, GST on a bill, bill-photo matching, undo, the admin PIN, an empty shop that stays empty, and Hindi / Marathi copy. Some tests expect a tool call to fail on purpose and then roll the database back. Those lines in the API log are the assertion, not a broken run.

---

## GST, in short

Prices on the shelf are the customer price, tax included. Torus splits that price into the taxable amount, CGST, and SGST. The split comes from the product category. Slabs used in the sample shop, and in the category table, are 0%, 5%, 18%, and 40%. Fresh milk and paneer resolve to 0%. Aerated drinks resolve to 40%. An unknown category falls back to 18% and says so.

You can set the shop GSTIN in Settings. It prints on the bill. HSN stays on the bill as the tax code. This is a category table maintained in the repo, aligned to the slabs shopkeepers meet after the GST 2.0 changes. It is not a filing portal, and a shop’s accountant still owns the return.

---

## What this build does not pretend

- Cameras, fridge probes, and a staff device are not connected. Those screens are previews on sample data.
- The phone does not yet queue a sale while the network is down. The shop computer does, because the database is on that computer.
- There is one shop and no user accounts. The PIN only guards a wipe.
- WhatsApp messages are drafts and links. They are not sent by a WhatsApp Business API.
- A live photo of a handwritten bill uses Sarvam, then Gemini. On the public site those keys are already on the Worker. On a local run with both empty, the two sample bills demonstrate the same flow.
- The first market is 15 to 25 shops in one neighbourhood, then the distributors who already supply them.
