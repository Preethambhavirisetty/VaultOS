"""Run against an explicitly provisioned Alembic-migrated test database."""

import os
import secrets
from unittest.mock import AsyncMock

import httpx
import pytest
from sqlalchemy.ext.asyncio import create_async_engine

import backend.app.api.application as main
from backend.app.api import banking
from backend.app.services import session, sync
from backend.main import app


@pytest.fixture
async def db(monkeypatch):
    url = os.getenv("VAULY_TEST_DB")
    if not url:
        pytest.skip("Set VAULY_TEST_DB to a migrated disposable database")
    engine = create_async_engine(url)
    for module in (banking, session, main):
        monkeypatch.setattr(module, "engine", engine)
    monkeypatch.setenv("JWT_SECRET", "test-only-session-key-32-characters")
    yield engine
    await engine.dispose()


async def test_private_import_replay_and_logout(db):
    async with httpx.AsyncClient(
        transport=httpx.ASGITransport(app=app),
        base_url="https://test",
        headers={"Origin": main.origin},
    ) as client:
        for first in [True, False]:
            credentials = {
                "email": secrets.token_hex(10) + "@example.com",
                "password": "a private demo password",
            }
            assert (await client.post("/api/register", json=credentials)).status_code == 200
            res = await client.get("/api/banking?month=2026-05")
            assert res.json()["activity"] == []
            if first:
                statement = {
                    "account": "Main",
                    "format": "csv",
                    "content": "id,date,name,amount\n1,2026-05-10,Shop,-0.29",
                }
                for _ in range(2):
                    assert (
                        await client.post("/api/banking/import", json=statement)
                    ).status_code == 200
                assert [
                    r["amount"]
                    for r in (await client.get("/api/banking?month=2026-05")).json()["activity"]
                ] == [29]
            assert (await client.post("/api/logout")).status_code == 200
            assert (await client.get("/api/me")).status_code == 401
            assert (await client.post("/api/login", json=credentials)).status_code == 200
            await client.post("/api/logout")


async def test_sync_pending_posted_replay_and_removal(db, monkeypatch):
    from decimal import Decimal

    item = secrets.token_hex(10)
    pending = dict(
        transaction_id="pending",
        pending=True,
        name="Shop",
        amount=Decimal("4.50"),
        account_id="acct",
        date="2026-03-01",
        iso_currency_code="USD",
    )
    posted = dict(pending, transaction_id="posted", pending=False, pending_transaction_id="pending")
    async with db.begin() as conn:
        await conn.exec_driver_sql("INSERT INTO profiles(name) VALUES (%s)", (item,))
        await conn.exec_driver_sql(
            "INSERT INTO bank_items(id,profile) VALUES (%s,%s)", (item, item)
        )
        for added, modified, removed, expected in [
            ([pending], [], [], ["pending"]),
            ([posted], [], [], ["posted"]),
            ([posted], [posted], [], ["posted"]),
            ([], [], [posted], []),
        ]:
            monkeypatch.setattr(
                sync,
                "plaid_request",
                AsyncMock(
                    side_effect=[
                        {"accounts": []},
                        {
                            "added": added,
                            "modified": modified,
                            "removed": removed,
                            "has_more": False,
                            "next_cursor": "cursor",
                        },
                    ]
                ),
            )
            await sync.import_item(conn, {"id": item, "token": "test", "sync_cursor": None})
            ids = (
                (
                    await conn.exec_driver_sql(
                        "SELECT id FROM bank_transactions WHERE item=%s", (item,)
                    )
                )
                .scalars()
                .all()
            )
            assert ids == expected
