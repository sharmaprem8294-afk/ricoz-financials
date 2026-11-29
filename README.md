# Ricoz Finance

A runnable **demo** of a multi-entity financial management workspace, using **Next.js + React + TypeScript**, **Node.js + Express**, and optional **MongoDB / Mongoose** persistence.

Inspired by the red-and-charcoal visual direction of https://innovation.ricoz.in/. This project is an implementation demo, not a representation of Ricoz's actual financial records or an officially issued financial product. All seeded companies, people, and transactions are fictional.

> **Fictional data only.** Both demo roles are intentionally publicly selectable. There is **no mobile OTP/SMS integration**. Do not store personal information or real company records. Setting `DEMO_MODE=false` deliberately prevents startup; it does not enable production authentication.

![Ricoz Finance demo overview](docs/screenshots/overview.png)

More previews: [dark mode](docs/screenshots/dark-mode.png) · [mobile](docs/screenshots/mobile.png).

## Run on your PC

Install **Node.js 22.12+** (a current Node 22 LTS patch is recommended) and npm. Open a terminal in this project folder:

```sh
npm ci
npm run dev
```

Open **http://localhost:3000**. Select **Explore as Admin** or **Explore as User**. The API runs on port 4000; the browser reaches it through the same-origin Next.js `/api` proxy.

**No MongoDB or SMS account is needed for the first look.** Without `MONGODB_URI`, the application uses an explicitly labeled, temporary in-memory store. Data resets on API restart. This fallback is for demos only, not a replacement for the required MongoDB deployment.

Use `localhost`, not a different hostname, unless you update the API's `WEB_ORIGIN`. The Origin check intentionally rejects mutations from an unexpected site. For access from your phone on the same Wi-Fi, set `WEB_ORIGIN=http://YOUR_PC_LAN_IP:3000`, restart the API, and use that URL. Do not expose your development server to the public internet.

### Configure MongoDB persistence

Copy the example files:

```sh
cp apps/api/.env.example apps/api/.env
cp apps/web/.env.example apps/web/.env.local
```

On Windows PowerShell, use `Copy-Item` instead of `cp` if needed. Edit `apps/api/.env`:

```dotenv
MONGODB_URI=mongodb+srv://YOUR_USER:YOUR_PASSWORD@YOUR_CLUSTER/ricoz_demo
```

Use your own Atlas connection string, a dedicated demo database, a least-privileged database user, and a restricted network allowlist. Keep secrets out of Git and chat. MongoDB must support transactions: **use Atlas or a replica set, not a standalone server**. Restart `npm run dev`. The UI should show **MongoDB connected**. The fictional dataset is created only when the database has no users.

### Alternative: Docker

Install Docker Engine/Desktop with Compose support, then run:

```sh
docker compose up --build -d
```

Open http://localhost:3000. This runs Next.js, Express, and a single-node MongoDB replica set. The database has a named volume and no published port. This local demo Compose configuration intentionally does not configure database authentication; do not use it for real data or expose MongoDB publicly.

```sh
docker compose logs -f
# Stop services; retains the database volume:
docker compose down
```

Do not remove the volume unless you intentionally want to erase the demo database.

## Included features

- Responsive dashboard with six KPIs, monthly revenue/expense chart, expense breakdown, entity performance, real import tasks, and audit events.
- Light/dark mode, persistent theme preference, mobile navigation, keyboard workspace search (`Ctrl/Cmd + K`), reduced-motion support, native accessible dialogs.
- Entity onboarding/editing, unique entity codes, parent/subsidiary links with cycle checks, INR and April–March fiscal year, user assignments, active/inactive status.
- Admin and assigned-entity User permissions enforced by the API, not merely hidden buttons.
- CSV/XLSX upload, header mapping, preview, common-account validation, exact decimal debit/credit checks, conservative duplicate detection, per-row errors, import history, transactional commit and revalidation.
- Common chart of accounts, general ledger, cumulative trial balance, balanced append-only adjustments.
- P&L, balance sheet, category-driven cash flow, and multi-entity **combined** reporting with date/entity filters.
- Searchable, sortable, paginated tables; CSV/Excel exports and print / Save as PDF. Print includes all rows matching the table search, not just the visible pagination page. Downloaded CSV/Excel files use report entity/date filters, **not** the table's local text search.
- User profile and permission management; newly created profiles cannot sign in until real authentication is implemented.
- Opaque random sessions stored as hashes, HTTP-only cookies, origin checks, security headers, request/file limits, rate limits, and application audit history.
- Docker demo deployment configuration, an optional HTTPS reverse-proxy configuration, API/schema documentation, and automated tests.

## Financial boundaries — important

- **Not formal consolidation:** combined reporting adds permitted entity values without ownership calculations, NCI, FX translation, purchase accounting, or intercompany eliminations. Counterparty tagging is accepted, but does not eliminate balances.
- **Not statutory accounting:** no GST/TDS engine, tax computation, Ind AS assurance, period locking, approval workflow, invoicing, or period-closing journals. Get accounting review before extending this to real records.
- Monetary calculations use `decimal.js`; amounts are stored and returned as decimal strings. JavaScript numbers are used only for UI presentation/charts.
- P&L uses movements inside the selected date range. Balance sheet and trial balance include **all posted history through the end date**. Cumulative profit is included in balance-sheet equity as unclosed earnings.
- Cash-flow categories are declared per journal. Journals with cash movements require `operating`, `investing`, or `financing`. Split mixed-purpose payments into separate journals.
- Imported account **values** must already match common account codes. Column mapping is implemented; arbitrary external-account crosswalks and accounting-software connectors are not.
- Fingerprints conservatively block identical same-date/category/line content even when the reference differs. This may flag genuinely identical transactions; review the source rather than silently bypassing the check.
- Import limits: UTF-8 CSV or one-sheet `.xlsx`, 2 MB upload, 20 MB expanded workbook, 5,000 data rows, 30 columns. Legacy `.xls`, formula/rich-text/hyperlink cells, macro content, and encrypted workbooks are not supported.
- The memory store is single-process and ephemeral. Use MongoDB for persistence and shared sessions. Large-volume reporting and background import queues are future work.

## Try an import

1. Sign in as Admin or User.
2. Open **Import center**; select an active entity.
3. Download the sample, or choose `samples/transactions.csv`.
4. Confirm column mappings, then **Validate & preview**. Nothing is posted yet.
5. Click **Confirm & import**. Reports update when the dates and entity are included.
6. Re-uploading the same file to the same entity demonstrates duplicate detection.
7. `samples/invalid-transactions.csv` demonstrates an unbalanced journal error.

The default report period is **1 April 2025 – 31 March 2026**, matching the sample dataset. This is fixed demo data, not live financial information.

## Project structure

```text
apps/
  api/
    src/app.js          Express API, authentication and authorization
    src/store.js        MongoDB schemas/repository and memory demo adapter
    src/accounting.js   Exact-decimal validation and report calculations
    src/imports.js      Safe file parsing, mapping and duplicate validation
    src/seed.js         Fictional, balanced sample dataset
    test/               API and accounting regression tests
  web/
    app/                Next.js routes, layout and styles
    components/         Application shell, views, import workflow and forms
    lib/api.ts          Typed frontend API contracts
    public/samples/     Downloadable CSV template
samples/                Valid and intentionally invalid examples
tests/e2e/              Playwright desktop/mobile integration tests
tests/integration/      Real temporary MongoDB replica-set tests
docs/                   API, database and deployment guides
```

## Commands

```sh
npm run dev          # Both development servers
npm test             # API/accounting regression suite
npm run typecheck    # Strict frontend TypeScript checks
npm run build        # Optimized Next.js build
npm start            # API + frontend; run build first
npm run test:mongo   # Temporary real MongoDB replica-set integration tests
npm run test:e2e     # Build, then browser tests
npm run format      # Format source and documentation
```

Browser tests need an installed Chromium:

```sh
npx playwright install chromium
# On Linux, if required system libraries are missing:
npx playwright install-deps chromium
```

Mongo integration tests download and launch a disposable MongoDB binary. They do not use your application database. Docker and a live hosting account are not required for those tests.

## GitHub and making the demo live

See **[docs/DEPLOYMENT.md](docs/DEPLOYMENT.md)** for pushing to your own GitHub repository, building locally, and deploying an HTTPS demo with a domain. No GitHub remote or hosting account is configured automatically, and no credentials are included.

- [API contract](docs/API.md)
- [Database and accounting architecture](docs/ARCHITECTURE.md)
- [Deployment and production-readiness checklist](docs/DEPLOYMENT.md)
