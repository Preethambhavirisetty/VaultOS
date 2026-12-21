# VaulyOS

React 18 and strict TypeScript serve the private dashboard. FastAPI runs on Python 3.12 with async SQLAlchemy/PostgreSQL. ARQ workers use Redis to schedule Plaid updates and recurring-payment detection. Imported USD amounts are signed integer cents throughout the API.

## Start the Sandbox stack

From the project root, export POSTGRES_PASSWORD (URL-safe), JWT_SECRET and BANK_TOKEN_KEY (independent, persistent random secrets of at least 32 characters). Add PLAID_CLIENT_ID and the Sandbox PLAID_SECRET for bank linking. CSV and OFX imports work without provider credentials. Compose defaults to Sandbox and uses its own PostgreSQL volume. The backend/.env used for local development is excluded from Docker builds. Shell settings take precedence over that file when running Python locally.

Run `docker compose up --build` and open http://localhost:5173. The API runs Alembic before serving requests. Sign in or register and connect a bank or import a statement. Localhost supports the secure session cookie; use HTTPS and configure APP_ORIGIN when hosting elsewhere. Existing passwords and encrypted bank tokens require the original database and BANK_TOKEN_KEY. Existing users sign in again for a JWT session.

## Data and migrations

Stop the legacy API and worker before upgrading an existing database. Back up the database and rehearse on a copy. Run `alembic -c backend/alembic.ini upgrade head` from the project root with the intended DATABASE_URL. The first revision adopts legacy tables and converts dollar amounts to integer cents in a transaction. Never run the old importer against migrated columns. The new worker command is `arq backend.app.workers.jobs.WorkerSettings`. Keep Sandbox and Production items in separate databases.

The dashboard displays posted USD activity. Positive stored amounts represent outflows. CSV columns are id,date,name,amount, with ISO dates and positive deposits. OFX imports accept one USD account per file. Use the same account nickname and transaction identifiers for overlapping imports. Replaying a statement updates matching records. Independently linked Plaid accounts and file imports have distinct identities; importing the same account both ways can double-count activity.

Provider transfer categories and recognizable transfer descriptions exclude internal movements from cash flow. Monthly recurring candidates use three distinct dates for the same account, merchant and outflow amount, spaced 26–35 days apart.

## Develop and verify

Install Python 3.12 dependencies using `pip install -r backend/requirements.txt` and frontend dependencies using `npm ci --prefix frontend`. Run FastAPI with `uvicorn backend.main:app --reload` and the frontend with `npm run dev --prefix frontend`.

- Regenerate the contract with `python -m backend.export_schema` and `npm run generate --prefix frontend`. Run `python -m backend.check_contract` to check for drift.
- Run `python -m pytest`. Set VAULY_TEST_DB to the SQLAlchemy URL of a disposable, migrated PostgreSQL database for integration tests. These tests write synthetic accounts.
- Run `ruff check backend` and `mypy backend/app backend/main.py`.
- Run `npm run build --prefix frontend`, `npm run lint --prefix frontend`, and `npm test --prefix frontend`.
- Run `npm run e2e --prefix frontend` with Playwright Chromium installed, or set CHROME_CHANNEL=chrome to use installed Chrome.
