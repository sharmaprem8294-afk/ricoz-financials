# Architecture and database schema

## Application boundary

One business group, many legal/business entities. There is **no multi-customer tenant model**. Admins access all entities; Users access only IDs assigned to their profile. The Express API reloads the user's current role/status/assignments from the store for every authenticated request, so changing assignments affects subsequent calls without waiting for cookie expiry.

Next.js renders the interface; Express owns business rules and calculations. The frontend uses a same-origin `/api` reverse proxy. It never receives database credentials or session tokens in JavaScript storage. The session cookie is opaque and HTTP-only.

The application boots only in explicit/demo-default mode. Real-data mode is intentionally disabled until a proper authentication and accounting implementation exists.

## Database collections

Schemas and indexes are executable in `apps/api/src/store.js`. Each record has a UUID-string `id` and ISO-string `createdAt`, except built-in demo IDs are stable descriptive strings. MongoDB also has its internal `_id`, omitted from API responses.

| Collection | Main fields                                                                                                                                                                   | Indexes / relationships                                                                                               |
| ---------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------- |
| `entities` | `id`, `code`, `name`, `parentId`, `currency`, `financialYearStartMonth`, `status`, `industry`, `email`, `address`, `registrationNumber`                                       | Unique `id`, unique `code`; `parentId → entities.id`                                                                  |
| `users`    | `id`, `name`, `email`, `role`, `entityIds[]`, `status`, `demoIdentity`                                                                                                        | Unique `id`, unique normalized `email`; entity IDs reference entities                                                 |
| `accounts` | `id`, `code`, `name`, `type`, `isCash`                                                                                                                                        | Unique `id`, unique `code`; common across the group                                                                   |
| `journals` | `id`, `entityId`, `date`, `reference`, `description`, `source`, `cashFlowCategory`, `fingerprint`, `importId?`, `createdBy`, `lines[]`                                        | Unique `id`, indexes on `entityId` and `date`, unique `(entityId, fingerprint)`, unique `(entityId, date, reference)` |
| `imports`  | `id`, `entityId`, `fileName`, `createdBy`, `status`, `headers[]`, `sourceRows[]`, `mapping`, `preview[]`, `validationErrors[]` (API alias: `errors`), counts, completion time | Unique `id`, `entityId` index                                                                                         |
| `sessions` | `id`, `tokenHash`, `userId`, `expiresAt`                                                                                                                                      | Unique `id`, unique token hash, TTL on expiry date                                                                    |
| `audit`    | `id`, `actorId`, `actorName`, `action`, `entityId?`, `detail`                                                                                                                 | Unique `id`; application-filtered by permitted scope                                                                  |

Journal lines are embedded, bounded to 100 for manual adjustments; imported journals are bounded by file limits. Each line contains `accountCode`, exact-decimal-string `debit`/`credit`, and optional `counterpartyEntityId`. Lines inherit their parent journal's entity and posting date; there is no unscoped financial-line API.

Foreign-key-like relationships are validated by the application. MongoDB does not enforce relational foreign keys. Entity deletion is deliberately not offered.

### Why no separate trial-balance, report, or transaction collection?

A balanced posted **journal with embedded lines** is the transaction source of truth. Ledger views, trial balance, P&L, balance sheet, and cash flow are derived from it to avoid independently edited totals drifting apart.

For this small demo, reports are computed on request, not stored snapshots. A production extension should add reviewed period definitions/locks, approvals, report versioning/snapshots, and appropriate aggregation/index/query plans rather than persisting mutable competing totals.

Fiscal configuration is restricted to INR and April–March. Reporting periods are validated date ranges, not fully managed financial-year/period records. Cross-fiscal periods are allowed and explicitly remain unclosed.

## Transactions and persistence

### MongoDB

The Mongoose repository runs entity assignment changes, user changes, journal posting, import commit and audit writes within MongoDB transactions. A replica set/Atlas deployment is required. Unique journal indexes provide a second duplicate barrier across concurrent API processes.

Source parsing and preview happen before posting. Import commit reloads the draft and rechecks all journals inside the transaction. A competing duplicate causes the complete commit to fail. After success, raw source rows are cleared; the first 100 preview rows and import metadata remain.

The sample-data seed is intended for one startup process on a new demo database. Starting several API processes simultaneously against an empty database is not a supported bootstrap workflow. Run the first instance/seed before scaling.

### Memory adapter

Provides the same repository interface for a dependency-free demo. Transactions serialize through a queue and commit a cloned snapshot only after the function succeeds. Failed operations roll back the entire snapshot. It is **not durable or multi-process safe**. Never scale memory-mode API processes or represent it as MongoDB storage.

## Accounting rules

All backend amount operations use `decimal.js` at precision 30, with two-decimal string storage/output. A line may have a positive debit or credit, not both; non-negative amounts must have at most two decimal places and 12 integer digits. Every journal must have a positive, balanced total.

Normal balances:

- Assets/expenses: debits minus credits.
- Liabilities/equity/revenue: credits minus debits.

Period P&L:

```text
Revenue  = sum(revenue credits − revenue debits in period)
Expenses = sum(expense debits − expense credits in period)
Profit   = Revenue − Expenses
```

Closing balance sheet uses all posted journals through the selected end date:

```text
Accumulated earnings = cumulative revenue − cumulative expenses
Equity = equity-account closing balances + accumulated earnings
Check = Assets − Liabilities − Equity
```

No closing journals are generated, so accumulated earnings must be included separately in equity. Introducing real year-end closing will require revising this treatment and testing for double counting.

Cash flow sums debit-minus-credit movements of common accounts marked `isCash`, grouped by each journal's declared cash-flow category. This is deliberately constrained; split mixed investing/operating/financing journals before import. Opening cash is all cash movement before the selected start date. Opening plus net categorized change must reconcile to closing cash.

Combined reporting applies these same calculations to the union of permitted selected entities. It does **not** eliminate intercompany receivables/revenue, recognize NCI, or perform FX/ownership accounting. Counterparty tags are only metadata at this stage.

## Import pipeline

```text
Upload with entity scope
  → extension/content/archive bounds checks
  → parse plain values
  → store draft and suggest header mappings
  → user confirms mapping
  → group by date/reference
  → validate accounts, dates, amounts, categories and balancing
  → duplicate checks
  → preview with row errors (no posting)
  → explicit confirmation
  → transaction: reload + revalidate + insert journals + update import + audit
  → reports derived from posted ledger
```

Raw uploads are memory buffers, not executable or disk-served files. The ZIP preflight bounds XLSX expansion before ExcelJS loads it. Formula-like strings in CSV remain text and fail numeric validation if used as amounts; frontend rendering escapes text, and report exports escape spreadsheet formula prefixes.

ExcelJS depends on `uuid` for conditional-format IDs. The root override upgrades its legacy transitive version to CommonJS-compatible `uuid@11.1.1+` to address the older buffer-bounds advisory; XLSX import/export regression tests cover this override. Keep reviewing this and all dependencies; a clean audit is a point-in-time result, not a security guarantee.

## Scope that is deliberately unfinished

Real SMS OTP, production identities/account recovery, customer multi-tenancy, intercompany elimination/reconciliation workflows, ownership accounting, source-account crosswalks, tax treatment, formal financial periods and close/lock, approval workflows, background jobs, large-data server pagination/aggregation, connectors to external accounting systems, automated backups/restore, cloud provisioning, and tamper-resistant audit archival.

The frontend/API implement a useful working demo and expose these limitations rather than silently treating unsupported accounting or security behavior as complete.
