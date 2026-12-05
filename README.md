# 🧺 PantryPal — Smart Grocery List & Inventory Manager

A full-stack, offline-capable PWA for households to share a shopping list, track pantry stock by lot,
get expiry/low-stock alerts, plan meals from what they already have, and watch grocery prices.

| Layer | Stack |
|---|---|
| Web (PWA) | Next.js 14 (App Router) · TypeScript · Tailwind · IndexedDB offline cache + write queue · Service Worker |
| API | NestJS 10 · Prisma · PostgreSQL · JWT · class-validator · Swagger (`/docs`) · SSE realtime |
| Jobs | BullMQ + Redis (daily 07:00 digest, usage-rate inference) |
| Ingest | FastAPI · Tesseract OCR (optional) · receipt parser · barcode resolver |
| Ops | Docker Compose · GitHub Actions CI · Jest / Supertest / Pytest / Playwright |

## Quick start (Docker)

```bash
cp .env.example .env            # set JWT_SECRET
docker compose up --build
docker compose exec api npx ts-node prisma/seed.ts   # optional demo data
```

* Web: http://localhost:3000  ·  API docs: http://localhost:3001/docs  ·  Ingest: http://localhost:8000/docs
* Demo login: `demo@grocery.app` / `demo1234` (second household member: `riya@grocery.app`)

## Local development

```bash
# 1. infra
docker compose up db redis -d
# 2. ingest
cd apps/ingest && pip install -r requirements.txt && uvicorn app:app --port 8000
# 3. api
cd apps/api && cp .env.example .env && npm i && npx prisma db push && npm run seed && npm run start:dev
# 4. web
cd apps/web && npm i && npm run dev        # proxies /api/* to http://localhost:3001
```

## Feature map (original spec → where it lives)

| Requirement | Implementation |
|---|---|
| Households + multi-member sharing, invites | `households/` – create, list, invite (existing user added; unknown email → pending invite auto-accepted on sign-up), owner/member roles |
| Items, lots, expiry, consume | `inventory/` – items, lots, `POST /inventory/consume`, `GET /inventory/overview` (soonest expiry first) |
| Shared grocery list grouped by aisle | `list/` – `GET /list/current`, `POST /list/:id/add`, `PATCH /list/entry/:id/check`; UI groups by `preferredAisle` |
| Smart suggestions (low stock, expiry, recipes) | `suggest/` – low stock, predicted run-out, expiry; recipe → only *missing* ingredients added |
| Recipes | `recipes/` – CRUD + pantry coverage % per recipe |
| Price history, last 5, trend | `prices/` – `GET /prices/item/:itemId/history`; trend arrows on list/pantry/price tracker |
| Barcode scanning | camera (`BarcodeDetector`) or manual entry → `GET /inventory/barcode/:code` → ingest service |
| Receipt import (OCR) | `POST /import/receipt` (one-shot) plus review flow `receipt/preview` → `commit` |
| Daily jobs (07:00) | `jobs/worker.ts` – BullMQ repeatable job per household → notifications |
| PWA / offline | `public/sw.js`, `lib/idb.ts`, `lib/api.ts` (cached GETs + queued writes) |
| Security | bcrypt(12), JWT, per-row household checks (`AccessService`), DTO validation, helmet, rate limits, upload type/size limits |
| Tests | Jest unit (`units`, `stock`), Supertest e2e, Pytest (parser/barcode), Playwright (UI + offline) |

## Additions beyond the spec

* **Consumption-rate learning** – every use is logged; the nightly job infers items/day and predicts *"runs out in ~2 days"* before you hit zero.
* **FIFO / first-expiry-first consumption** across lots, and **unit conversion** (kg↔g, L↔ml, tbsp↔ml) for stock totals and recipes.
* **Waste tracking** – "Discard" logs waste; dashboard and Insights show waste % and spend trends.
* **"Finished shopping" flow** – checked items move into the pantry (with optional store + shelf life) and feed price history.
* **"I cooked this"** – deducts a recipe's ingredients from the pantry.
* **Live family sync** (Server-Sent Events) – one person ticks an item, everyone sees it instantly.
* **Offline write queue** – tick items in a shop with no signal; changes replay on reconnect.
* **Receipt review step**, in-app **alerts centre**, CSV export, dark mode, health check, Swagger docs.

## Notes & production hardening

* The container runs `prisma db push` for zero-setup. For production, create real migrations once (`npx prisma migrate dev --name init`) and switch the start command to `prisma migrate deploy`.
* Set a strong `JWT_SECRET`; terminate TLS in front of the web container.
* OCR: the ingest image bundles Tesseract. Without it, the service returns demo lines (flagged "Demo OCR" in the UI).
* Barcode lookups use a local catalog first; set `ENABLE_OFF=1` to also query Open Food Facts.
* Realtime fan-out is in-process; for multiple API replicas move `RealtimeService` onto Redis pub/sub.
