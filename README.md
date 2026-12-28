# VaultOS

[![Verify VaultOS](https://github.com/Preethambhavirisetty/VaultOS/actions/workflows/check.yml/badge.svg)](https://github.com/Preethambhavirisetty/VaultOS/actions/workflows/check.yml)
[![Python 3.12](https://img.shields.io/badge/Python-3.12-3776AB?logo=python&logoColor=white)](backend/requirements.txt)
[![FastAPI](https://img.shields.io/badge/FastAPI-0.115+-009688?logo=fastapi&logoColor=white)](backend/requirements.txt)
[![React 18 + TypeScript](https://img.shields.io/badge/React%2018-Strict%20TypeScript-3178C6?logo=typescript&logoColor=white)](frontend/package.json)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)

**VaultOS** is a private, self-hostable personal finance ledger and bank-sync platform built with **async FastAPI (Python 3.12)**, **PostgreSQL 16 + Alembic**, **Redis + ARQ background workers**, and a **strict TypeScript + React 18** dashboard. Every USD monetary value is stored and computed as **signed integer cents** end to end, backed by automated OpenAPI-to-TypeScript contract drift checks and Playwright E2E tests.

---

## Table of Contents

- [Key Features](#key-features)
- [Architecture & System Design](#architecture--system-design)
- [Tech Stack](#tech-stack)
- [Repository Structure](#repository-structure)
- [Prerequisites & Quick Start](#prerequisites--quick-start)
- [Environment Variables](#environment-variables)
- [API & Contract Workflow](#api--contract-workflow)
- [Data Model & Migrations](#data-model--migrations)
- [Testing, Linting & Verification](#testing-linting--verification)
- [Security Considerations](#security-considerations)
- [Known Limitations](#known-limitations)
- [Contributing & License](#contributing--license)

---

## Key Features

- **Exact Integer-Cent Ledger**: All posted USD amounts are stored as signed integer cents (`positive = outflow`, `negative = inflow/deposit`) to eliminate floating-point rounding drift.
- **Interactive Financial Dashboard**:
  - **Account Deck**: Clickable linked & manual account cards with balances, available credit, sync status, and one-click per-account filtering.
  - **KPI Summary Cards**: Animated integer-cent metrics for Money In, Money Out, Net Cash Flow (with savings rate), and Recurring Outflows.
  - **Period & Direction Filters**: Statement month picker plus sub-month window filtering (Full month, Week, Specific date, Custom range), direction pills (All, Inflow, Outflow, Recurring), and instant search across merchants, accounts, and categories.
  - **Cash Flow & Expense Mix**: Recharts daily Income/Expenses bar chart, weekly inflow-vs-outflow pulse bars, and an interactive conic-gradient Expense Mix donut toggleable between Categories and Merchants.
  - **Category Breakdown & Merchant Icons**: Share-of-spend progress bars, merchant alias/favicon resolution with SVG fallbacks, and an accessible Transaction Detail modal.
  - **Command Palette**: Keyboard-accessible section jump (`⌘K` / `Ctrl+K`).
- **Automated Bank Sync & Statement Replay**:
  - **Plaid Integration**: Link US bank accounts via Plaid Link, store encrypted access tokens with PostgreSQL `pgcrypto`, and sync incrementally via ARQ/Redis workers every 30 seconds.
  - **Idempotent CSV & OFX Imports**: Upload USD CSV (`id,date,name,amount`) or OFX files (up to 2 MB) without needing Plaid credentials; replaying a statement updates matching records cleanly.
  - **Recurring Charge Detection**: Scheduled ARQ cron job detects monthly recurring outflows (3+ distinct dates for the same account, merchant, and amount, spaced 26–35 days apart).
- **Contract-First Engineering**: `backend/check_contract.py` verifies in CI that `frontend/openapi.json` and generated `frontend/src/lib/schema.ts` never drift from the FastAPI application.

---

## Architecture & System Design

```mermaid
flowchart LR
    Browser["Browser<br/>React 18 + Strict TS<br/>Vite / Recharts"] -->|HTTPS / HTTP :5173| Nginx["Nginx Web Container<br/>Static SPA + /api Proxy"]
    Nginx -->|/api/*| API["FastAPI API<br/>Python 3.12 · Async SQLAlchemy<br/>JWT + Argon2id"]
    API -->|Async SQL + pgcrypto| PG[("PostgreSQL 16<br/>Alembic Migrations")]
    API -->|Plaid Link / Token Exchange| Plaid["Plaid API<br/>(Sandbox / Prod)"]
    Worker["ARQ Worker<br/>Sync + Recurring Cron"] -->|Enqueue / Schedule| Redis[("Redis 7")]
    Worker -->|Cursor Sync + Recurring SQL| PG
    Worker -->|Transactions Sync| Plaid
```

### Key Engineering Decisions

| Decision | Rationale |
|---|---|
| **Signed integer cents throughout** | Eliminates IEEE-754 floating-point errors in cash-flow aggregation, recurring matching, and UI formatting. |
| **Idempotent statement replay** | CSV/OFX imports key on account nickname and transaction ID so overlapping monthly exports update rather than duplicate entries. |
| **OpenAPI contract drift gate** | CI regenerates the OpenAPI spec and `openapi-typescript` types into a temp directory and fails if they differ from checked-in files. |
| **Encrypted bank tokens at rest** | Plaid access tokens are encrypted inside PostgreSQL via `pgcrypto` (`pgp_sym_encrypt`) using a separate `BANK_TOKEN_KEY` (`>= 32` chars). |
| **Transfer exclusion** | Provider `TRANSFER_*` and `LOAN_PAYMENTS_CREDIT_CARD_PAYMENT` categories are excluded from cash-flow inflow/outflow totals so internal moves don't inflate spend. |

---

## Tech Stack

### Backend (`backend/requirements.txt`)

| Component | Package / Version |
|---|---|
| Runtime | Python 3.12 |
| Web Framework | `fastapi>=0.115,<1`, `uvicorn>=0.34,<1` |
| Validation | `pydantic>=2.10,<3`, `email-validator>=2.2,<3` |
| Database & Migrations | PostgreSQL 16, `SQLAlchemy[asyncio]>=2.0,<2.1`, `psycopg[binary]>=3.2,<4`, `alembic>=1.14,<2` |
| Background Workers | Redis 7, `arq>=0.26,<0.28` |
| Auth & Security | `argon2-cffi>=23,<26`, `PyJWT>=2.10,<3`, PostgreSQL `pgcrypto` |
| Banking & Parsing | `plaid-python==48.2.0`, `ofxparse==0.21` |
| Quality & Testing | `pytest`, `pytest-asyncio`, `httpx`, `ruff`, `mypy` |

### Frontend (`frontend/package.json`)

| Component | Package / Version |
|---|---|
| Runtime & Bundler | Node 22, `vite@^6.4.1`, `typescript@^5.9.3` (`strict: true`) |
| UI & Routing | `react@^18.3.1`, `react-router-dom@^7.18.8`, `tailwindcss@^4.1.0`, `framer-motion@^15.0.3` |
| Data & Forms | `@tanstack/react-query@^5.108.9`, `openapi-fetch@^0.17.0`, `react-hook-form@^7.93.0`, `zod@^4.6.7`, `zustand@^5.1.0` |
| Charts & Banking | `recharts@^3.11.3`, `react-plaid-link@^5.0.0`, `cmdk@^1.1.1` |
| Quality & Testing | `vitest@^5.1.2`, `@playwright/test@^1.66.1`, `eslint@^9.39.5`, `typescript-eslint@^8.76.0`, `openapi-typescript@^7.13.0` |

---

## Repository Structure

```text
VaultOS/
├── .github/
│   ├── PULL_REQUEST_TEMPLATE.md
│   └── workflows/check.yml         # Full CI: contract, Alembic, pytest, ruff, mypy, lint, vitest, build, Docker + Playwright E2E
├── backend/
│   ├── app/
│   │   ├── api/
│   │   │   ├── application.py      # FastAPI app, CSRF origin middleware, Argon2id auth routes
│   │   │   └── banking.py          # Plaid Link/exchange/renew, manual accounts, CSV/OFX import, overview query
│   │   ├── models/database.py      # Async SQLAlchemy engine & migration guard
│   │   ├── schemas/contracts.py    # Pydantic response models (Overview, Account, Transaction, etc.)
│   │   ├── services/               # ledger.py, provider.py, session.py, statements.py, sync.py
│   │   └── workers/jobs.py         # ARQ WorkerSettings, Plaid sync & recurring-charge cron jobs
│   ├── migrations/                 # Alembic env.py + 0001_ledger.py + baseline.sql
│   ├── tests/                      # Unit & PostgreSQL integration tests (ledger, OFX, provider, integration)
│   ├── check_contract.py           # Verifies OpenAPI + TS schema match backend
│   ├── export_schema.py            # Writes frontend/openapi.json
│   ├── Dockerfile
│   └── requirements.txt
├── frontend/
│   ├── e2e/                        # Playwright specs (access.spec.ts, statement.spec.ts)
│   ├── src/
│   │   ├── components/             # Amount.tsx, GlassCard.tsx, Palette.tsx, ui/button.tsx
│   │   ├── features/
│   │   │   ├── auth/Auth.tsx       # Login & registration forms (15+ char password policy)
│   │   │   └── dashboard/          # Dashboard, AccountDeck, StatsCards, PeriodFilter, FlowInsights,
│   │   │                           # CategoryBreakdown, MerchantIcon, TransactionDetailModal, ImportStatement,
│   │   │                           # analytics.ts, analytics.test.ts, summary.test.ts
│   │   └── lib/                    # client.ts (openapi-fetch), schema.ts (generated), utils.ts
│   ├── Dockerfile                  # Multi-stage Node 22 build -> Nginx Alpine
│   ├── nginx.conf                  # SPA fallback + /api/ reverse proxy
│   └── package.json
├── compose.yaml                    # PostgreSQL 16 + Redis 7 + FastAPI + ARQ Worker + Nginx Web
├── pyproject.toml                  # ruff, mypy, pytest configuration
├── .env.example
├── CONTRIBUTING.md
└── LICENSE
```

---

## Prerequisites & Quick Start

### Option 1: Full Docker Compose Stack (Recommended)

Requires **Docker** and **Docker Compose v2**.

1. Export required secrets (or copy `.env.example` to `.env` and populate values):
   ```bash
   export POSTGRES_PASSWORD="choose-a-url-safe-password"
   export JWT_SECRET="$(python3 -c 'import secrets; print(secrets.token_urlsafe(32))')"
   export BANK_TOKEN_KEY="$(python3 -c 'import secrets; print(secrets.token_urlsafe(32))')"
   # Optional: required only for Plaid bank linking (CSV/OFX import works without them)
   export PLAID_CLIENT_ID=""
   export PLAID_SECRET=""
   ```
2. Build and start all services (PostgreSQL, Redis, FastAPI API, ARQ Worker, Nginx Web):
   ```bash
   docker compose up --build
   ```
3. Open **http://localhost:5173** in your browser. The API automatically runs `alembic -c backend/alembic.ini upgrade head` before serving traffic.

### Option 2: Local Development

Requires **Python 3.12**, **Node 22**, **PostgreSQL 16**, and **Redis 7**.

```bash
# 1. Install dependencies
python3.12 -m venv .venv && source .venv/bin/activate
pip install -r backend/requirements.txt
npm ci --prefix frontend

# 2. Run database migrations
export DATABASE_URL="postgresql://vaulyos:your-password@localhost:5432/vaulyos"
export JWT_SECRET="at-least-32-chars-random-jwt-signing-secret"
export BANK_TOKEN_KEY="at-least-32-chars-random-bank-encryption-key"
alembic -c backend/alembic.ini upgrade head

# 3. Start backend API, ARQ worker, and Vite dev server (3 terminals)
uvicorn backend.main:app --reload                        # http://127.0.0.1:8000
arq backend.app.workers.jobs.WorkerSettings              # background sync + recurring cron
npm run dev --prefix frontend                            # http://localhost:5173 (proxies /api -> :8000)
```

> **Note:** `backend/.env` (when used for local Python runs) is excluded from Docker builds via `.dockerignore`. Shell environment variables always take precedence over `.env` files.

---

## Environment Variables

| Variable | Required | Default | Description |
|---|---|---|---|
| `POSTGRES_PASSWORD` | Yes (Compose) | — | URL-safe PostgreSQL password for the `vaulyos` user in `compose.yaml`. |
| `DATABASE_URL` | Yes (Local) | `postgresql:///vaulyos` | PostgreSQL connection URL (automatically adapted to `postgresql+psycopg` by `database.py`). |
| `REDIS_URL` | Worker | `redis://localhost:6379` | Redis DSN for ARQ background jobs and cron scheduling. |
| `JWT_SECRET` | Yes | — | Persistent random secret (`>= 32` chars) for signing `finance_session` JWT cookies. |
| `BANK_TOKEN_KEY` | Yes (Plaid) | — | Persistent random secret (`>= 32` chars) used with PostgreSQL `pgcrypto` to encrypt Plaid access tokens. |
| `APP_ORIGIN` | No | `http://localhost:5173` | Expected `Origin` header enforced on all `POST` requests (set to your HTTPS origin in production). |
| `WEB_PORT` | No (Compose) | `5173` | Host port bound on `127.0.0.1` for the Nginx web container. |
| `PLAID_ENV` | No | `sandbox` | Plaid environment (`sandbox` or `production`; keep Sandbox and Production data in separate databases). |
| `PLAID_CLIENT_ID` | Optional | `""` | Plaid client ID (only needed for automated bank linking; CSV/OFX imports work without it). |
| `PLAID_SECRET` | Optional | `""` | Plaid secret matching `PLAID_ENV`. |
| `VAULY_TEST_DB` | Tests only | — | SQLAlchemy URL (`postgresql+psycopg://...`) of a disposable, migrated PostgreSQL DB for integration tests. |
| `STACK_E2E_URL` | E2E only | — | Base URL of a running disposable stack for `frontend/e2e/statement.spec.ts`. |

---

## API & Contract Workflow

### Routes

| Method | Path | Auth | Description |
|---|---|---|---|
| `POST` | `/api/register` | Public | Register a new profile (valid email, password 15–256 chars) and issue session cookie. |
| `POST` | `/api/login` | Public | Authenticate with Argon2id verification + 5-attempt / 15-min lockout. |
| `POST` | `/api/logout` | Cookie | Revoke session token and clear `finance_session` cookie. |
| `GET` | `/api/me` | Cookie | Return the authenticated user's `Profile`. |
| `GET` | `/api/banking?month=YYYY-MM` | Cookie | Return `Overview` (`accounts`, `connections`, `activity`, `manual`) for the requested month. |
| `POST` | `/api/banking/link` | Cookie | Create a Plaid Link token for connecting a US bank. |
| `POST` | `/api/banking/exchange` | Cookie | Exchange a Plaid `public_token` and store the encrypted access token. |
| `POST` | `/api/banking/{item_id}/renew` | Cookie | Create a Plaid Link update token for a connection needing re-authentication. |
| `POST` | `/api/banking/manual` | Cookie | Upsert a manual Checking, Savings, or Credit card account balance. |
| `POST` | `/api/banking/import` | Cookie | Import a USD CSV (`id,date,name,amount`) or OFX statement (max 2 MB) idempotently. |

### OpenAPI → TypeScript Contract Sync

Whenever backend routes or Pydantic schemas change, regenerate the checked-in contract and verify zero drift:

```bash
python -m backend.export_schema
npm run generate --prefix frontend
python -m backend.check_contract
```

---

## Data Model & Migrations

Schema changes are managed exclusively via **Alembic** (`backend/alembic.ini`). The baseline schema (`backend/migrations/versions/baseline.sql` + `0001_ledger.py`) defines:

- `profiles` — user accounts, Argon2id `password_hash`, login lockout counters (`failed_attempts`, `retry_after`).
- `sessions` — hashed session tokens with expiry timestamps.
- `bank_items` — Plaid items with `pgcrypto`-encrypted `secret`, incremental `sync_cursor`, `synced_at`, and error/re-auth flags.
- `bank_accounts` — linked & imported accounts with integer-cent `balance`, `available`, `credit_limit`, `subtype`, and `currency`.
- `bank_transactions` — posted/pending ledger entries with signed integer-cent `amount`, `posted` date, `category`, and `recurring` flag.
- `manual_accounts` — user-tracked accounts with integer-cent balances.

Run migrations against your target `DATABASE_URL`:
```bash
alembic -c backend/alembic.ini upgrade head
```

> **Upgrading legacy databases:** Back up first and rehearse on a copy. Revision `0001_ledger` adopts legacy tables and converts dollar `numeric` columns to integer cents in a single transaction. Never run legacy importers against migrated columns.

---

## Testing, Linting & Verification

All commands below run automatically on every push and pull request in [`.github/workflows/check.yml`](.github/workflows/check.yml):

```bash
# OpenAPI / TypeScript contract drift check
python -m backend.check_contract

# Backend tests, linter, and static type check
alembic -c backend/alembic.ini upgrade head
python -m pytest
ruff check backend
mypy backend/app backend/main.py

# Frontend linter, unit tests, typecheck & production build
npm run lint --prefix frontend
npm test --prefix frontend
npm run build --prefix frontend

# Playwright E2E tests (mocked access spec; set STACK_E2E_URL for full-stack statement spec)
npm run e2e --prefix frontend
```

---

## Security Considerations

- **Password Storage**: Argon2id via `argon2-cffi`, with a timing-safe dummy hash check for unknown emails and a 15-minute lockout after 5 consecutive failed logins.
- **Session & CSRF Protection**: `HttpOnly` session cookies signed with `JWT_SECRET`, `Cache-Control: no-store` on all API responses, and strict `Origin` header validation (`APP_ORIGIN`) on every `POST` request.
- **Encryption at Rest**: Plaid access tokens are encrypted inside PostgreSQL using `pgcrypto` (`pgp_sym_encrypt`) with `BANK_TOKEN_KEY`. Losing `BANK_TOKEN_KEY` makes stored bank tokens unreadable.
- **Production Deployment**: Always terminate TLS/HTTPS in front of Nginx and set `APP_ORIGIN` to your exact HTTPS URL. Never reuse `JWT_SECRET`, `BANK_TOKEN_KEY`, or `POSTGRES_PASSWORD`.

---

## Known Limitations

- **USD-Only Activity**: CSV/OFX imports and dashboard summaries currently process USD accounts and transactions.
- **Dual-Source Accounts**: Independently linking a bank via Plaid and also importing CSV/OFX statements for the same account creates separate identities and can double-count transactions.
- **Statement-Month Scope**: `GET /api/banking` returns activity scoped to the selected `YYYY-MM` statement month; sub-month period filters (Week, Specific date, Custom range) filter within the loaded month.
- **Internal Naming**: Several internal identifiers (`VAULY_TEST_DB`, default Postgres user/db `vaulyos` in `compose.yaml`) retain the project's original prototype name for backwards compatibility with existing databases and CI.

---

## Contributing & License

Contributions are welcome — see [CONTRIBUTING.md](CONTRIBUTING.md) for local setup, contract checks, and pull request guidelines.

Licensed under the [MIT License](LICENSE).
