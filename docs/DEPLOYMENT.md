# Local, GitHub, and live demo deployment

## What is and is not deployed

The source is created in the current workspace. That workspace may be remote rather than your personal computer. Copy/download the project or push it to your own GitHub repository to move it to another PC. Dependencies (`node_modules`) and generated `.next` files need not be copied; run `npm ci` on the destination.

**No GitHub repository, domain, or hosting resources are created by these files.** Those require your account access and authorization. Do not paste private keys, SMS credentials, connection strings, or access tokens into chat.

The configurations below publish a **demo**, not a production financial system. Both role-selection buttons are intentionally public. Protect a shared demo with your hosting provider's access gate or a reviewed reverse-proxy login if only invited testers should access it. Never put real data into this workspace, even behind that extra password.

## 1. Put the project on your GitHub

Create an **empty private repository** in your own GitHub account, without an automatically generated README. In the project folder:

```sh
git status
# If the folder is not already a Git repository:
git init -b main

git add .
git diff --cached --stat
# Check that no .env, credentials, uploads, or private data are staged.
git commit -m "Build Ricoz financial dashboard demo"
git remote add origin https://github.com/YOUR_USERNAME/ricoz-finance.git
git push -u origin main
```

If an `origin` remote already exists, inspect `git remote -v` before changing it. Authenticate through Git Credential Manager, an authorized GitHub CLI on your PC, or an SSH key. Do not embed an access token in the remote URL or source files.

On another PC:

```sh
git clone https://github.com/YOUR_USERNAME/ricoz-finance.git
cd ricoz-finance
npm ci
npm run dev
```

GitHub stores your source; **GitHub Pages cannot run this Express/MongoDB application**. A Node-capable host or server is required.

## 2. Run an optimized build locally

```sh
npm ci
npm run build
npm start
```

Open http://localhost:3000. This is a production-optimized frontend **build**, but still a demo application. It uses memory storage unless `MONGODB_URI` is configured in `apps/api/.env` or the process environment.

`API_INTERNAL_URL` controls the frontend's server-to-server API proxy. Next.js rewrites are included at build time: set this variable **before building**, and rebuild whenever the API origin changes. Never put a database URI or SMS secret in a `NEXT_PUBLIC_*` variable.

## 3. Publish an HTTPS demo on your server

Prerequisites:

- A Linux VPS/server that you control, Docker Engine, and Docker Compose.
- A domain/subdomain, for example `finance-demo.yourdomain.com`.
- DNS A records pointing to the server; add AAAA only if IPv6 routing is correctly configured.
- Inbound ports **80 and 443** available for Caddy and certificate issuance. Keep database/API ports closed; secure SSH access separately.
- A private repository deployment credential configured directly on the server, not in the repo.

On the server, clone the source. Create a **root** `.env` file (ignored by Git) containing:

```dotenv
DEMO_DOMAIN=finance-demo.yourdomain.com
```

Use only the hostname: no `https://`, path, or trailing slash. Then:

```sh
docker compose -f compose.yaml -f compose.live.yaml config
# Inspect the resolved configuration; it may display secrets if you add any later.
docker compose -f compose.yaml -f compose.live.yaml up --build -d
docker compose -f compose.yaml -f compose.live.yaml logs -f
```

Visit `https://finance-demo.yourdomain.com` after DNS propagates and Caddy obtains a certificate.

The request path is:

```text
Browser --HTTPS--> Caddy --> Next.js:3000 --private network--> Express:4000 --> MongoDB:27017
```

The base Compose file binds port 3000 to server loopback only. Caddy is the public entry point; MongoDB and Express have no published ports. A named volume persists the **fictional demo** database. This single-node, unauthenticated MongoDB setup is only a convenience for an isolated demo Docker network, not a production database security design.

The live override sets:

- `WEB_ORIGIN=https://your-demo-domain` — required for mutation origin checks.
- `COOKIE_SECURE=true` — session cookies sent over HTTPS only.
- `TRUST_PROXY=true` — trusts one proxy hop for the API's rate limiter in this specific topology.

Do not set broad proxy trust on a directly exposed API. If your hosting topology differs, review the exact proxy chain and forwarded-header behavior.

### Verify after deployment

1. `GET https://YOUR_DOMAIN/api/health` should return `status: ok`, `mode: demo`, `storage: mongodb`.
2. Confirm demo and OTP-not-connected notices remain visible.
3. Sign in as each demo role; verify the User cannot access other entities or user-management APIs.
4. Upload the sample CSV; validate and commit; confirm balances still reconcile.
5. Restart the app containers and verify fictional records persist.
6. Verify CSV/Excel export, mobile layouts, dark mode, logout, and cookie `Secure`/`HttpOnly` flags.
7. Keep access restricted to testers if an openly mutable demonstration is undesirable.

### Update the deployed demo

```sh
git pull --ff-only
docker compose -f compose.yaml -f compose.live.yaml up --build -d
```

Keep a recovery plan before changing schemas. There is no migration framework or automated rollback included. Do not run `docker compose down -v` against data you intend to keep.

## 4. Alternative: hosted frontend + hosted API + MongoDB Atlas

You can use a Next.js-capable platform for the frontend, a long-running Node service for Express, and Atlas for MongoDB. Exact provider interfaces, pricing, and limits must be checked when you choose the hosts.

- Deploy from the repository root so npm workspaces resolve correctly.
- API install: `npm ci`; start: `npm start -w @ricoz/api`.
- API environment: `MONGODB_URI` (private), `DEMO_MODE=true`, exact frontend `WEB_ORIGIN`, `COOKIE_SECURE=true` for HTTPS, and provider-appropriate `PORT`/proxy trust.
- Frontend build environment: `API_INTERNAL_URL=https://YOUR_API_HOST`; build: `npm run build`; start, for a generic Node host: `npm start -w @ricoz/web`.
- Browser requests must continue to use frontend `/api` so cookie authentication remains same-origin. Do not point the browser directly at a different API domain without deliberately redesigning cookie/CORS/CSRF controls.
- Use an authenticated Atlas database user and a restricted network allowlist. Avoid permanently allowing all IP addresses.
- Keep one API instance initially: the request rate limiter is in-process. Multi-instance deployment requires a shared limiter and additional concurrency/load testing.

## Before any real-data production release

This is future implementation work, **not a switch to flip**:

- Replace the public demo login and remove/disable demo identities and seeding in real-data deployments.
- Integrate a chosen SMS OTP provider server-side. Verify applicable Indian sender/template registrations with that provider. Add short code expiration, hashed code storage, attempt/resend limits, replay protection, rate limits by phone/IP/device, enumeration-safe responses, and delivery/error handling. Never return a code in API JSON, logs, or the browser.
- Use verified phone ownership, secure admin bootstrap/invitations, revocation, privileged-action reauthentication, and a reviewed account recovery flow.
- Accountants must approve the chart, account mapping, fiscal periods, opening balances, closing workflow, GST/TDS/tax treatment, cash-flow rules, and financial statements.
- Implement and test actual intercompany reconciliation/elimination and ownership accounting before labeling combined output as formal consolidated statements.
- Add period locking, adjustment approvals, import jobs/queues, idempotency, pagination, quotas, malware scanning where indicated, load tests, and transaction concurrency tests at expected volumes.
- Review authorization at every resource, access revocation, parent relationships, sensitive exports, CSP, session lifecycle, dependency updates, and external service access. Arrange an independent security review.
- Use authenticated encrypted database connections, controlled network access, managed secrets, encryption at rest, and appropriate data retention/deletion policies.
- Establish scheduled backups with monitoring and **test restoring them**. The demo includes a persistent volume, not a proven backup/recovery service.
- Add production monitoring, alerting, structured redacted logs, tamper-resistant audit retention, incident response, and CI/CD deployment approvals.

Docker builds and actual cloud provisioning require Docker/hosting access. A passing local optimized build and disposable MongoDB integration tests do not establish that your chosen live environment has been deployed or secured.
