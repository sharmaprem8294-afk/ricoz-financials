# API contract

Base URL: `/api` through the frontend. Direct local Express origin: `http://localhost:4000`.

All browser requests use same-origin credentials. Mutations require the exact configured `Origin` header, including demo sign-in. Responses containing application data use `Cache-Control: no-store`.

JSON errors use:

```json
{ "error": "Human-readable summary", "details": ["Optional validation detail"] }
```

Status codes: `400` malformed input/mapping, `401` no valid session, `403` role/entity/origin denied, `404` missing resource, `409` duplicate/state conflict, `422` financial validation failure, `429` rate limit. Unhandled errors return a generic `500` without a stack trace.

IDs are strings. Timestamps are ISO-8601 UTC. Posting dates use exact `YYYY-MM-DD`. **Monetary amounts are decimal strings**, never client-authoritative calculated totals.

## Authentication and workspace

### `GET /health` — public

```json
{ "status": "ok", "mode": "demo", "storage": "memory" }
```

Storage is `memory` or `mongodb`.

### `GET /meta` — public

Returns demo/storage mode, `smsConfigured: false`, and the fictional-data warning.

### `POST /auth/demo` — public demo only

```json
{ "role": "admin" }
```

`role` must be `admin` or `user`. The API selects only the corresponding built-in demo identity. Returns `{ "user": User }` and an eight-hour opaque `ricoz_session` cookie (`HttpOnly`, `SameSite=Lax`, `Path=/api`, `Secure` when configured). Only the token hash is stored in the database. Sign-in rate limit: 30 per 15 minutes per IP/process; all API routes also have a 1,000-per-15-minute limiter.

This is **not OTP or proof of identity**. There is no send-OTP or verify-OTP endpoint.

### `POST /auth/logout`

Revokes the current session and expires the cookie. Returns `{ "ok": true }`.

### `GET /bootstrap`

Returns:

```text
{
  user: User,
  users: User[],              # all for Admin, current profile only for User
  entities: Entity[],         # permitted entities only
  accounts: Account[],        # shared common chart
  mode: "demo",
  storage: "memory" | "mongodb",
  defaultPeriod: { from: "2025-04-01", to: "2026-03-31" }
}
```

## Entity management

- `GET /entities` → `{ entities: Entity[] }`, permitted entities only.
- `GET /entities/:id` → `{ entity: Entity }`, authorized entity only.
- `POST /entities` — Admin; creates an entity; returns `201 { entity }`.
- `PUT /entities/:id` — Admin; full replacement of editable profile fields; returns `{ entity }`.

Create/update request:

```json
{
  "name": "Horizon Technologies (Demo)",
  "parentId": "entity-1",
  "currency": "INR",
  "financialYearStartMonth": 4,
  "status": "active",
  "industry": "Technology",
  "email": "finance@example.test",
  "address": "Fictional address",
  "registrationNumber": "",
  "userIds": ["demo-user"]
}
```

Only `name` is required for creation. Defaults: no parent, INR, April start, active, empty optional profile strings. `userIds`, when supplied, replaces explicit user assignments for this entity; when omitted, existing assignments are unchanged. Admin access is always global regardless of assignments. Empty parent is represented by `null`, not an empty string. Parent existence and cycles are validated. Inactive entities remain reportable but reject new imports/journals.

Entity response fields: `id`, generated `code` (`RZ-005`, etc.), `createdAt`, and profile fields above, excluding `userIds` (assignments reside on users). Entity deletion is not implemented to avoid orphaning financial history.

## User management — Admin only

- `GET /users` → `{ users: User[] }`.
- `POST /users` → `201 { user, notice }`.
- `PUT /users/:id` → `{ user, notice }`.

```json
{
  "name": "Demo Teammate",
  "email": "teammate@example.test",
  "role": "user",
  "entityIds": ["entity-2", "entity-3"],
  "status": "active"
}
```

Response adds `id`, `createdAt`, `demoIdentity`. Email is unique and normalized to lowercase. Assigned IDs must exist. Built-in demo identities must remain active and retain their roles. New profiles are not SMS invitations and cannot sign in until a real authentication flow is implemented. No phone numbers are collected in this demo.

## Common chart of accounts

- `GET /accounts` → `{ accounts: Account[] }`, any signed-in profile.
- `POST /accounts` — Admin → `201 { account: Account }`.

```json
{ "code": "5400", "name": "Professional fees", "type": "expense", "isCash": false }
```

`code`: unique 4–8 digits. `type`: `asset | liability | equity | revenue | expense`. `isCash` defaults false; cash accounts must be assets. Response adds `id`, `createdAt`. Existing accounts cannot be reclassified/deleted in this demo, protecting posted reports.

## Financial adjustments — Admin only

### `POST /journals`

```json
{
  "entityId": "entity-2",
  "date": "2026-03-31",
  "reference": "ADJ-2026-001",
  "description": "Accrued professional fees",
  "cashFlowCategory": "none",
  "lines": [
    { "accountCode": "5200", "debit": "123.45", "credit": "0", "counterpartyEntityId": null },
    { "accountCode": "2000", "debit": "0", "credit": "123.45", "counterpartyEntityId": null }
  ]
}
```

Returns `201 { journal }`. Requires an active entity, 2–100 lines, existing common accounts, real date, positive debit **or** credit per line, and equal exact totals. Amounts are non-negative plain decimal strings, at most 12 integer digits and two fractional digits. Scientific notation, grouping separators, and currency signs are rejected. A journal moving cash must declare `operating`, `investing`, or `financing`; `none` is allowed when net cash does not change.

Counterparty IDs, if supplied, must identify another existing entity. Tagging does **not** perform elimination. The server sets `source: adjustment`, normalized two-decimal amounts, creator, fingerprint, ID, and timestamp. Posted entries are append-only; use a reversing journal to correct them.

## Import workflow

All steps enforce entity access; completion also checks the entity is active. The entire commit is atomic. Posting never occurs on inspection or preview.

### 1. `POST /imports/inspect`

Multipart fields:

- `entityId`: active permitted entity ID.
- `file`: one UTF-8 `.csv` or plain-value `.xlsx`.

Limits: 2 MB uploaded file, 5,000 data rows, 30 unique non-empty headers, 80-character headers, 1,000 characters per source value. XLSX: exactly one worksheet, 20 MB cumulative expanded archive size, maximum 1,500 archive entries. Macro/encrypted/formula/hyperlink/rich-text content and legacy XLS are rejected.

Response `201`:

```text
{
  import: ImportDraft,        # status = "mapping", sourceRows not exposed
  sample: object[],           # first five original source rows
  fields: string[]            # supported mapping keys
}
```

`ImportDraft`: `id`, `createdAt`, `entityId`, `createdBy`, `fileName`, `status`, `headers`, `mapping`, `preview`, `errors`, `rowCount`, `journalCount`, optional `completedAt`.

### 2. `POST /imports/:id/preview`

```json
{
  "mapping": {
    "date": "date",
    "reference": "reference",
    "accountCode": "accountCode",
    "debit": "debit",
    "credit": "credit",
    "description": "description",
    "cashFlowCategory": "cashFlowCategory",
    "counterpartyEntityId": "counterpartyEntityId"
  }
}
```

All eight mapping keys must be present. Optional `description` and `counterpartyEntityId` may map to `""`. Each non-empty source column can be mapped only once. Header mapping does not translate account-code values: source account codes must already match the common chart.

Rows are grouped into journals by `(date, reference)`. Each group must have consistent cash-flow category and pass journal validation. Duplicate detection is scoped to the entity and rejects an existing `(date, reference)` or a same-date/category/account-line content fingerprint. Fingerprints also include counterparty IDs, but intentionally ignore reference and line order.

Returns `200 { import: ImportDraft, errorCount: number }` even when row validation fails. Status becomes `ready` or `invalid`. At most 100 preview rows and 200 errors are returned; every source row is validated.

```json
{ "row": 2, "field": "journal", "message": "Debits ₹10000.00 do not equal credits ₹9000.00." }
```

### 3. `POST /imports/:id/commit`

No request body. Requires status `ready`. Revalidates mappings, accounts, duplicate state and financial constraints inside the transaction, then inserts journals and the audit event, marks import `completed`, and removes raw source rows from the stored draft.

Returns `{ import: ImportDraft }`. Repeat commits return `409`. If another import creates a duplicate after preview, commit returns `422` and inserts nothing. Correct mapping/re-preview, or fix the source file and begin a new upload. Draft deletion and automated draft retention are not implemented.

### `GET /imports`

Returns `{ imports: ImportDraft[] }` for permitted entities, newest first. Raw source rows are never included. Both roles may inspect/preview/commit within permitted entities. Uploaded binary files are not saved to disk.

## Reports and dashboard

### `GET /reports?from=2025-04-01&to=2026-03-31&entities=entity-2,entity-3`

`from`, `to`: inclusive, real calendar dates. Defaults match the sample fiscal year. `entities`: comma-separated permitted entity IDs. Omit to use **all accessible entities**. Selecting even one unauthorized entity returns `403` rather than silently changing the selection.

Response:

```text
{
  from, to, currency: "INR", entityCount, activeEntities,
  summary: { assets, liabilities, equity, revenue, expenses, profit, cash, balanceCheck },
  periodAccounts: AccountBalance[],
  closingAccounts: AccountBalance[],
  retainedEarnings,
  monthly: [{ month: "2025-04", revenue, expenses }],
  cashFlow: { operating, investing, financing, opening, closing, netChange, reconciliationDifference },
  entityPerformance: [{ id, name, code, status, revenue, expenses, profit, journalCount }],
  ledger: [{ id, journalId, entityId, entity, date, reference, description, source, accountCode, accountName, debit, credit, counterpartyEntityId }],
  notes: string[]
}
```

`AccountBalance` includes account fields plus `debit`, `credit`, normal-side `balance`, and signed `netDebit`. Numeric counts are numbers; every monetary field is a decimal string.

- Revenue/expenses/profit, monthly chart, ledger: selected period only.
- Assets/liabilities/equity and trial balance: all history through `to`.
- Equity includes accumulated unclosed earnings, also returned separately.
- Cash opening is before `from`; closing is through `to`.
- `balanceCheck = assets − liabilities − equity`.
- Cash-flow reconciliation difference equals actual cash change minus categorized cash change.
- Multiple entities are added arithmetically: **no intercompany eliminations or ownership accounting**.

### `GET /reports/export`

Same entity/date filters, plus:

- `type`: `pnl | balance-sheet | cash-flow | trial-balance | ledger | consolidated`.
- `format`: `csv | xlsx`.

Returns a file with a `Content-Disposition` attachment filename. Formulas in textual exported values are escaped. The demo warning and period are embedded. `consolidated` exports entity comparison, **not a statutory consolidated report**. Print/Save as PDF is a browser frontend feature, not a server-generated PDF endpoint.

## Audit history

### `GET /audit`

Returns `{ entries: Activity[] }`, newest first, latest 200 visible events. Admin sees all; User sees permitted entity events and their own non-entity events. Fields: `id`, `createdAt`, `actorId`, `actorName`, `action`, `entityId`, `detail`.

This is an application log, not independently immutable/tamper-resistant audit archival.
