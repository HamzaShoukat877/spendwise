# Spendwise

**Team spend management for small companies.** Employees file expenses, managers approve them within category limits, admins handle the exceptions, and every change lands in an audit log.

Built as a production-style monorepo: NestJS API, Next.js app, PostgreSQL via Prisma, with the business rules in one shared, framework-free package.

[![CI](https://github.com/HamzaShoukat877/spendwise/actions/workflows/ci.yml/badge.svg)](https://github.com/HamzaShoukat877/spendwise/actions/workflows/ci.yml)

---

## What it does

- **Organisations and roles.** Anyone can create an organisation and invite people by link as Owner, Admin, Manager or Member. Each organisation's data is isolated from every other.
- **Expense workflow.** Draft → Submitted → Approved or Rejected → Reimbursed. Rejections need a reason, and a rejected expense can be fixed and resubmitted.
- **Category policies.** Each category can require a receipt and cap what a Manager may approve. Over the cap, only an Admin or Owner can approve. Expenses dated in the future or more than 90 days back are refused.
- **No self-approval.** That holds for every role, Owners included.
- **Reports and export.** A monthly breakdown by category, and a CSV export that's safe to open in Excel (formula injection is neutralised).
- **Audit log.** Every change is recorded with who, what and when, in the same database transaction as the change itself.

**Try it:** open the [live demo](https://spendwise-web-phi.vercel.app/login) and choose **Try the demo**. Each visitor gets a private sample workspace, deleted after 24 hours.

Demo logins after seeding a local database: `owner@acme.test`, `admin@acme.test`, `manager@acme.test` and `member@acme.test`, all with the password `spendwise-demo-2026`.

## Landing page

`/` is a static landing page, `apps/web/public/index.html`, served by a `beforeFiles` rewrite in `next.config.mjs`. The app itself starts at `/app` (signed-in users) and `/<org-slug>`.

- **Built with the [taste-skill](https://github.com/leonxlnx/taste-skill) design kit** (MIT, licence in `public/assets/LICENSE-taste-skill.txt`). The kit's CSS and scripts live unmodified in `public/assets`; the page uses its system classes and UI fragments, rewritten with Spendwise's own screens.
- **Two scroll moments, no animation library.** The rules statement turns from grey to ink word by word as it crosses the screen, and the workflow section pins while its three steps open one by one and the screen beside them changes. Both follow the scrollbar both ways. The pin runs on screens at least 1024 px wide and 640 px tall; elsewhere, and under `prefers-reduced-motion`, the steps stand as plain rows.
- **Short laptop screens.** From 1280 px every section grows past one screen rather than lay its rows over the next one, so a 1080p laptop at 125 or 150% scaling shows nothing overlapping.
- **Truthful content.** Every rule on the page (category limits, the 90-day window, no self-approval, the four roles) is a rule in `@spendwise/domain`. The roles table is the permission matrix the API enforces, and the terminal in the questions section shows the rules package's real test run. No testimonials, logos or invented numbers.
- **SEO:** one H1, ordered headings, Open Graph and Twitter cards (`share.jpg`), `robots.txt`, `sitemap.xml`, and JSON-LD (`SoftwareApplication`, `FAQPage`). Set `NEXT_PUBLIC_SITE_URL` in production and add the canonical link in `index.html` once the domain is known.

## Tech stack

| Layer | Choice |
| --- | --- |
| Web | Next.js 15 (App Router), React 19, Tailwind CSS 4, Sonner toasts |
| API | NestJS 11 on Express, Zod validation |
| Data | PostgreSQL 16, Prisma 6 |
| Auth | argon2id passwords, 15-minute JWT access cookie, rotating refresh token with reuse detection |
| Shared rules | `@spendwise/domain`: roles, state machine, policies, money, CSV, input schemas |
| Tests | `node:test` for the domain rules, Jest + Supertest against real Postgres, Playwright end to end |
| Delivery | Docker, Docker Compose, GitHub Actions, Dependabot |

## Architecture

```mermaid
flowchart LR
  B[Browser] -->|same origin| W[Next.js app]
  W -->|/api/* rewrite| A[NestJS API]
  subgraph API
    G1[JwtAuthGuard] --> G2[OrgGuard: membership + permission]
    G2 --> C[Controllers]
    C --> S[Services]
    S --> D[(@spendwise/domain)]
  end
  S -->|Prisma, one transaction per change + audit row| P[(PostgreSQL)]
  W -. imports types and rules .-> D
```

### Key decisions

- **The rules live in one package, with no framework.** `transition()` decides who can move an expense where. The API enforces it, and the web app calls the same function to decide which buttons to show, so the two can't drift apart. The package runs in plain Node and is tested in milliseconds.
- **Row-level tenancy, enforced at the edge.** `OrgGuard` resolves `:orgSlug` to the caller's membership, and every query then filters by that `orgId`. Non-members get **404, not 403**, so the API never confirms that another tenant's organisation exists. The e2e suite has a dedicated tenant-isolation block.
- **Concurrency through conditional updates.** A status change is `UPDATE … WHERE id = ? AND org_id = ? AND status = <expected>`. If two managers approve at once, one gets `200` and the other `409 STALE`. There's a test for exactly that.
- **Refresh-token rotation with reuse detection.** Each refresh issues a new token and revokes the old one. Presenting a revoked token again revokes the whole token family, which logs out a thief and the victim alike and forces a fresh sign-in.
- **Same-origin cookies.** Next.js proxies `/api/*`, so auth cookies are first-party, `httpOnly` and `SameSite=Lax`. No token is ever readable from JavaScript.
- **Money as integer minor units.** `"0.1"` becomes `10` and nothing is stored as a float.

## Security

| Area | What is in place |
| --- | --- |
| Passwords | argon2id hashing. Unknown emails are checked against a dummy hash, so both cases take the same time and return the same error. |
| Sessions | 15-minute JWT access cookie plus a rotating refresh cookie scoped to `/api/auth`. Both are `httpOnly`, `SameSite=Lax`, and `Secure` in production. Only a SHA-256 hash of each refresh token is stored. |
| Token theft | Reusing a rotated refresh token revokes its whole family. JWTs are pinned to HS256 and the `spendwise` issuer. |
| Brute force | Per-IP limits on login (10/min), registration (5/min), demo workspaces (5/min) and refresh (30/min), plus a per-account lock after 5 wrong passwords in 15 minutes. |
| CSRF | `SameSite=Lax` cookies, and the API refuses any write whose `Origin` is not the web app. |
| Tenancy | Every query is scoped by the caller's membership. Non-members get 404. Role changes cannot promote above the actor's own rank. |
| Input | Every body and query is validated with zod schemas shared with the web app. Receipt links must be http(s). Amounts are capped at 10,000,000.00. |
| Output | One error shape and no stack traces. The web app turns every error code into a plain-English toast (`apps/web/src/lib/errors.ts`). CSV exports neutralise spreadsheet formulas. |
| Web | CSP, `X-Frame-Options: DENY`, `nosniff`, a strict referrer policy and HSTS on HTTPS deployments. Post-login redirects only accept paths on this site. |
| Config | The API refuses to start in production with insecure cookies, a non-HTTPS origin or the example JWT secret. |

Opening `/api/auth/me` in a browser where you are signed in shows your own profile: the browser sends your session cookie. That is expected; another browser, or anyone without your cookie, gets `401`.

## Project structure

```text
spendwise/
├── packages/domain/        # roles, expense workflow, policy engine, money, CSV, zod schemas (+ tests)
├── apps/api/               # NestJS
│   ├── prisma/             # schema.prisma, seed.ts
│   ├── src/
│   │   ├── auth/           # register, login, refresh, logout, cookies
│   │   ├── common/         # guards, zod pipe, error filter, request context
│   │   ├── orgs/           # organisations, members, invitations
│   │   ├── categories/ expenses/ reports/ audit/
│   │   └── main.ts, app.module.ts, env.ts
│   └── test/               # e2e suite against real Postgres
├── apps/web/               # Next.js
│   ├── src/app/            # login, register, onboarding, invite, [orgSlug]/…
│   ├── src/components/     # ui primitives, expense table, form and actions
│   └── e2e/                # Playwright
├── docker-compose.yml
└── .github/                # CI, Dependabot, PR template
```

## Data model

```mermaid
erDiagram
  User ||--o{ Membership : has
  Organization ||--o{ Membership : has
  Organization ||--o{ Category : defines
  Organization ||--o{ Expense : owns
  Organization ||--o{ Invitation : sends
  Organization ||--o{ AuditLog : records
  User ||--o{ Expense : submits
  Category ||--o{ Expense : classifies
  User ||--o{ RefreshToken : holds
  Membership { uuid orgId uuid userId Role role }
  Expense { int amountMinor ExpenseStatus status bool needsElevatedApproval date spentOn }
  Category { int maxAmountMinor bool requiresReceipt }
  AuditLog { string action string entityType uuid entityId json metadata }
```

## API

All routes are under `/api`. Organisation routes require membership; the permission column shows what the role needs beyond that.

| Method and path | Permission | Notes |
| --- | --- | --- |
| `POST /auth/register` · `/auth/login` · `/auth/refresh` · `/auth/logout` | public | Rate-limited to 10 per minute per route |
| `GET /auth/me` | signed in | User and their memberships |
| `POST /orgs` | signed in | Creator becomes Owner |
| `GET /orgs/:org` | member | Includes your role and permission list |
| `PATCH /orgs/:org` | `org:update` | Rename |
| `GET /orgs/:org/members` | member | |
| `PATCH /orgs/:org/members/:userId` | `member:update-role` | Admins grant up to Manager; the last Owner can't be demoted |
| `DELETE /orgs/:org/members/:userId` | `member:remove`, or yourself | |
| `GET`, `POST /orgs/:org/invitations` | `member:invite` | Returns a single-use link token, valid 7 days |
| `POST /invitations/accept` | signed in | Email must match the invitation |
| `GET /orgs/:org/categories` · `POST` · `PATCH /:id` | read: member · write: `category:manage` | |
| `GET /orgs/:org/expenses?status&mine&from&to&page&pageSize` | member | Members see only their own |
| `POST /orgs/:org/expenses` · `PATCH /:id` | `expense:create` · submitter while draft or rejected | |
| `POST /orgs/:org/expenses/:id/submit` | submitter | `422` with `violations` if the policy fails |
| `POST …/approve` · `…/reject` | `expense:approve` | Reject needs `{ reason }`; over-limit needs `expense:approve-over-limit` |
| `POST …/reimburse` | `expense:reimburse` | |
| `GET /orgs/:org/reports/monthly?month=YYYY-MM` | `report:read` | |
| `GET /orgs/:org/exports/expenses.csv?from&to` | `report:read` | |
| `GET /orgs/:org/audit?page&entityId` | `audit:read` | |
| `GET /health` | public | Database ping |

Errors always look like `{ "error": "CODE", "message": "…" }`. Validation errors add `fields: [{ path, message }]`.

## Getting started

**Prerequisites:** Node.js 22 and Docker Desktop.

```bash
git clone https://github.com/HamzaShoukat877/spendwise.git
cd spendwise
npm install
cp apps/api/.env.example apps/api/.env
cp apps/web/.env.example apps/web/.env.local
docker compose up -d postgres       # Postgres 16 on :5432, plus a spendwise_test database
npm run db:migrate                  # applies the migrations in apps/api/prisma/migrations
npm run db:seed                     # demo organisation "acme"
npm run dev                         # API on :4000, web on http://localhost:3000
```

On Windows PowerShell, use `copy` instead of `cp`, and set environment variables with `$env:DATABASE_URL = "…"` before the command rather than as a prefix.

`npm install` also builds `@spendwise/domain` (via `prepare`), which the API and web app import.

## Tests

```bash
npm test -w @spendwise/domain       # rules: roles, workflow, policies, money, CSV, schemas
DATABASE_URL=postgresql://spendwise:spendwise@localhost:5432/spendwise_test npx -w @spendwise/api prisma migrate deploy
DATABASE_URL=postgresql://spendwise:spendwise@localhost:5432/spendwise_test npm test -w @spendwise/api
npx -w @spendwise/web playwright install chromium && npm run test:e2e -w @spendwise/web   # with `npm run dev` running
```

The API suite refuses to run unless `DATABASE_URL` points at a `*_test` database, because it truncates every table.

The suites cover:

- Tenant isolation: another org's data comes back as 404, and cross-org category IDs are rejected.
- Role limits, including no self-approval and over-limit expenses that need an Admin.
- The policy engine, plus rejection with a reason and resubmission.
- Concurrent approvals: one wins, the other gets 409.
- CSV formula escaping.
- Refresh-token reuse detection.
- Identical errors for an unknown email and a wrong password.
- Account lock after repeated wrong passwords, cross-site write rejection, forged tokens and overflowing amounts.

## Deployment

Both apps deploy to Vercel from this one repository, as two Vercel projects, with Postgres on [Neon](https://neon.tech) (free tier). The browser only talks to the web app, which proxies `/api/*` to the API, so cookies stay first-party.

**1. Database.** Create a Neon project. Copy the **pooled** connection string (used by the app) and the **direct** one (used for migrations).

**2. API project.** In Vercel, choose **Add New → Project**, import this repo, and set **Root Directory** to `apps/api`. `apps/api/vercel.json` sets the install and build commands; the build runs the migrations. Add these environment variables:

| Variable | Value |
| --- | --- |
| `NODE_ENV` | `production` |
| `DATABASE_URL` | Neon pooled connection string |
| `DIRECT_URL` | Neon direct connection string |
| `JWT_ACCESS_SECRET` | output of `node -e "console.log(require('crypto').randomBytes(48).toString('base64url'))"` |
| `WEB_ORIGIN` | the web project's URL, for example `https://spendwise.vercel.app` (set it after step 3, then redeploy) |
| `TRUST_PROXY` | `1` |

Check `https://<api-project>.vercel.app/api/health` returns `{"status":"ok"}`.

**3. Web project.** Import the same repo again with **Root Directory** `apps/web`, and set `API_URL` to the API project's URL. `API_URL` is read at build time, so redeploy after changing it. Then go back to step 2, set `WEB_ORIGIN` to this project's URL and redeploy the API.

**4. Demo data (optional).** From your machine, run the seed against Neon to create the demo organisation:

```bash
DATABASE_URL="<neon direct url>" npm run db:seed
```

The seed deletes and recreates the `acme` demo organisation and the `@acme.test` users only.

**Other hosts.** `apps/api/Dockerfile` runs anywhere that runs containers (Render, Fly.io, Railway); it applies migrations on start. Set the same variables, with `TRUST_PROXY` matching the number of proxies in front of it. `docker compose up --build` runs the whole stack locally.

## Known limitations and next steps

- Invitation links are shown to the inviter instead of being emailed. Next step: a BullMQ job that sends transactional email.
- Receipts are links. Next step: presigned S3/R2 uploads with size and type limits.
- Billing (Stripe subscriptions with seat limits and idempotent webhooks) is designed but not built.
- Postgres row-level security as a second line of tenant isolation.
- Rate limits and the login lock are kept in memory, so each server instance counts on its own. With several instances, move them to Redis.
- A signed-out access token stays valid until it expires (up to 15 minutes). A token denylist would end it immediately.

## License

MIT © Hamza Shoukat
