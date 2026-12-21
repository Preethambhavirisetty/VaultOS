from backend.app.services.ledger import minor
from backend.app.services.provider import plaid_request


async def import_item(db, item):
    token = item["token"]
    accounts = (await plaid_request("accounts/get", access_token=token))["accounts"]
    await db.exec_driver_sql("DELETE FROM bank_accounts WHERE item=%s", (item["id"],))
    for account in accounts:
        balance = account["balances"]
        await db.exec_driver_sql(
            "INSERT INTO bank_accounts (item,id,name,balance,currency,subtype,available,credit_limit) VALUES (%s,%s,%s,%s,%s,%s,%s,%s)",
            (
                item["id"],
                account["account_id"],
                account["name"],
                minor(balance["current"]),
                balance.get("iso_currency_code") or balance.get("unofficial_currency_code"),
                account.get("subtype"),
                minor(balance.get("available")),
                minor(balance.get("limit")),
            ),
        )
    cursor = item["sync_cursor"]
    while True:
        page = await plaid_request(
            "transactions/sync", access_token=token, **({"cursor": cursor} if cursor else {})
        )
        for tx in page["added"] + page["modified"]:
            if tx.get("pending_transaction_id"):
                await db.exec_driver_sql(
                    "DELETE FROM bank_transactions WHERE item=%s AND id=%s AND pending",
                    (item["id"], tx["pending_transaction_id"]),
                )
            await db.exec_driver_sql(
                """INSERT INTO bank_transactions (item,id,account,posted,name,amount,currency,pending,category) VALUES (%s,%s,%s,%s,%s,%s,%s,%s,%s)
                ON CONFLICT (item,id) DO UPDATE SET account=excluded.account, posted=excluded.posted,
                name=excluded.name, amount=excluded.amount, currency=excluded.currency, pending=excluded.pending, category=excluded.category""",
                (
                    item["id"],
                    tx["transaction_id"],
                    tx["account_id"],
                    tx["date"],
                    tx.get("merchant_name") or tx["name"],
                    minor(tx["amount"]),
                    tx.get("iso_currency_code") or tx.get("unofficial_currency_code"),
                    tx["pending"],
                    (tx.get("personal_finance_category") or {}).get("detailed"),
                ),
            )
        for tx in page["removed"]:
            await db.exec_driver_sql(
                "DELETE FROM bank_transactions WHERE item=%s AND id=%s",
                (item["id"], tx["transaction_id"]),
            )
        cursor = page["next_cursor"]
        if not page["has_more"]:
            break
    await db.exec_driver_sql(
        """UPDATE bank_items SET sync_cursor=%s,synced_at=now(),issue=NULL,needs_login=false,
               next_sync=now()+interval '15 minutes' WHERE id=%s""",
        (cursor, item["id"]),
    )
