"""US bank connection and incremental import."""

import os
from decimal import Decimal
from typing import Literal

from fastapi import APIRouter, Depends, Query
from pydantic import BaseModel, Field

from backend.app.models.database import engine
from backend.app.schemas.contracts import Link, Overview, Success
from backend.app.services.ledger import is_transfer, minor
from backend.app.services.provider import plaid_request
from backend.app.services.session import current_profile
from backend.errors import Failure

router = APIRouter(prefix="/api/banking")


def encryption_key():
    key = os.getenv("BANK_TOKEN_KEY", "")
    if len(key) < 32:
        raise Failure(
            503,
            "bank_key_missing",
            "Automatic bank linking needs server setup. Configure BANK_TOKEN_KEY, PLAID_CLIENT_ID and PLAID_SECRET for the API and sync worker, then restart them. Manual accounts are available now.",
        )
    return key


class Exchange(BaseModel):
    public_token: str = Field(min_length=1, max_length=512)


@router.post("/link", response_model=Link)
async def link(profile=Depends(current_profile)):
    encryption_key()
    result = await plaid_request(
        "link/token/create",
        user={"client_user_id": profile["name"]},
        client_name="VaulyOS",
        products=["transactions"],
        transactions={"days_requested": 730},
        country_codes=["US"],
        language="en",
    )
    return {"link_token": result["link_token"]}


@router.post("/exchange", response_model=Success)
async def exchange(data: Exchange, profile=Depends(current_profile)):
    key = encryption_key()
    async with engine.begin() as db:
        result = await plaid_request("item/public_token/exchange", public_token=data.public_token)
        await db.exec_driver_sql(
            """INSERT INTO bank_items(id,profile,secret)
                      VALUES (%s,%s,pgp_sym_encrypt(%s,%s))""",
            (result["item_id"], profile["name"], result["access_token"], key),
        )
    return {"ok": True}


@router.post("/{item_id}/renew", response_model=Link)
async def renew(item_id: str, profile=Depends(current_profile)):
    async with engine.begin() as db:
        item = (
            (
                await db.exec_driver_sql(
                    """SELECT pgp_sym_decrypt(secret,%s) AS token FROM bank_items
                             WHERE id=%s AND profile=%s""",
                    (encryption_key(), item_id, profile["name"]),
                )
            )
            .mappings()
            .first()
        )
    if not item:
        raise Failure(404, "connection_missing", "This connection could not be found.")
    result = await plaid_request(
        "link/token/create",
        user={"client_user_id": profile["name"]},
        client_name="VaulyOS",
        access_token=item["token"],
        country_codes=["US"],
        language="en",
    )
    return {"link_token": result["link_token"]}


class ManualAccount(BaseModel):
    bank: str = Field(min_length=1, max_length=80, pattern=r"\S")
    nickname: str = Field(min_length=1, max_length=80, pattern=r"\S")
    kind: Literal["Checking", "Savings", "Credit card"]
    balance: Decimal = Field(max_digits=16, decimal_places=2)


@router.post("/manual", response_model=Success)
async def save_manual(data: ManualAccount, profile=Depends(current_profile)):
    async with engine.begin() as db:
        await db.exec_driver_sql(
            """INSERT INTO manual_accounts (profile,bank,nickname,kind,balance)
                      VALUES (%s,%s,%s,%s,%s)
                      ON CONFLICT (profile,bank,nickname,kind) DO UPDATE SET balance=excluded.balance""",
            (
                profile["name"],
                data.bank.strip(),
                data.nickname.strip(),
                data.kind,
                minor(data.balance),
            ),
        )
    return {"ok": True}


@router.get("", response_model=Overview)
async def overview(
    profile=Depends(current_profile), month: str | None = Query(default=None, pattern=r"^[1-9][0-9]{3}-(0[1-9]|1[0-2])$")
):
    async with engine.begin() as db:
        owner = (profile["name"],)
        items = (
            (
                await db.exec_driver_sql(
                    "SELECT id, synced_at, issue, needs_login FROM bank_items WHERE profile=%s ORDER BY id",
                    owner,
                )
            )
            .mappings()
            .all()
        )
        accounts = (
            (
                await db.exec_driver_sql(
                    """SELECT json_build_array(a.item,a.id)::text AS account_key,a.name,a.balance,a.currency,a.subtype,a.available,a.credit_limit FROM bank_accounts a
            JOIN bank_items i ON i.id=a.item WHERE i.profile=%s ORDER BY a.name,a.id""",
                    owner,
                )
            )
            .mappings()
            .all()
        )
        manual = (
            (
                await db.exec_driver_sql(
                    """SELECT bank,nickname,kind,balance FROM manual_accounts
                               WHERE profile=%s ORDER BY bank,nickname""",
                    owner,
                )
            )
            .mappings()
            .all()
        )
        month_start = f"{month}-01" if month else None
        activity = (
            (
                await db.exec_driver_sql(
                    """SELECT t.name,t.posted,t.amount,t.currency,t.pending,t.recurring,t.category,a.name AS account,
                   json_build_array(t.item,t.account)::text AS account_key
            FROM bank_transactions t JOIN bank_items i ON i.id=t.item
            LEFT JOIN bank_accounts a ON (a.item,a.id)=(t.item,t.account)
            WHERE i.profile=%s AND (%s::date IS NULL OR (t.posted >= %s::date AND t.posted < %s::date + interval '1 month'))
              AND NOT t.pending AND t.currency='USD' ORDER BY t.posted DESC,t.id""",
                    (*owner, month_start, month_start, month_start),
                )
            )
            .mappings()
            .all()
        )
    entries = [dict(row) for row in activity]
    for row in entries:
        if not row["category"] and is_transfer(None, row["name"]):
            row["category"] = "TRANSFER_INTERNAL"
    return {"manual": manual, "connections": items, "accounts": accounts, "activity": entries}


class Statement(BaseModel):
    account: str = Field(min_length=1, max_length=100, pattern=r"\S")
    format: Literal["csv", "ofx"]
    content: str = Field(min_length=1, max_length=2_000_000)


@router.post("/import", response_model=Success)
async def import_statement(statement: Statement, profile=Depends(current_profile)):
    import asyncio

    from backend.app.services.ledger import import_id
    from backend.app.services.statements import parse_statement

    name = statement.account.strip()
    try:
        rows = await asyncio.to_thread(parse_statement, statement.format, statement.content, name)
    except Exception:
        raise Failure(
            422,
            "invalid_statement",
            "Check the statement format, currency and transaction references.",
        ) from None
    item = "import-" + import_id(profile["name"], name)
    async with engine.begin() as db:
        await db.exec_driver_sql(
            "INSERT INTO bank_items(id,profile,synced_at) VALUES (%s,%s,now()) ON CONFLICT(id) DO UPDATE SET synced_at=now()",
            (item, profile["name"]),
        )
        await db.exec_driver_sql(
            "INSERT INTO bank_accounts(item,id,name,currency) VALUES (%s,%s,%s,'USD') ON CONFLICT DO NOTHING",
            (item, name, name),
        )
        await db.exec_driver_sql(
            """INSERT INTO bank_transactions(item,account,id,posted,name,amount,currency,pending)
            VALUES (%s,%s,%s,%s,%s,%s,'USD',false) ON CONFLICT(item,id) DO UPDATE SET
            posted=excluded.posted,name=excluded.name,amount=excluded.amount""",
            [(item, name, *r) for r in rows],
        )
    return {"ok": True}
