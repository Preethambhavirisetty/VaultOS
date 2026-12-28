import os
from collections import defaultdict

from arq import cron
from arq.connections import RedisSettings

from backend.app.api.banking import encryption_key
from backend.app.models.database import engine, require_migration
from backend.app.services.ledger import is_transfer, monthly_payment_dates
from backend.app.services.sync import import_item
from backend.errors import classify


async def refresh(ctx):
    async with engine.connect() as db:
        items = (
            (
                await db.exec_driver_sql(
                    "SELECT id FROM bank_items WHERE secret IS NOT NULL AND next_sync<=now()"
                )
            )
            .scalars()
            .all()
        )
    for item in items:
        await ctx["redis"].enqueue_job("sync_bank", item, _job_id="sync:" + item)


async def sync_bank(ctx, item_id):
    async with engine.begin() as db:
        item = (
            (
                await db.exec_driver_sql(
                    """SELECT id,sync_cursor,pgp_sym_decrypt(secret,%s) AS token FROM bank_items
            WHERE id=%s AND secret IS NOT NULL AND next_sync<=now() FOR UPDATE SKIP LOCKED""",
                    (encryption_key(), item_id),
                )
            )
            .mappings()
            .first()
        )
        if item:
            try:
                async with db.begin_nested():
                    await import_item(db, item)
            except Exception as exc:
                failure = classify(exc)
                await db.exec_driver_sql(
                    """UPDATE bank_items SET issue=%s,needs_login=%s,
                next_sync=now()+interval '5 minutes' WHERE id=%s""",
                    (failure.message, failure.code == "bank_login_required", item_id),
                )


async def recurring(ctx):
    async with engine.begin() as db:
        rows = (
            await db.exec_driver_sql("""SELECT item,account,lower(name),amount,posted,category FROM bank_transactions
            WHERE NOT pending AND amount>0""")
        ).all()
        groups = defaultdict(list)
        for item, account, name, amount, posted, category in rows:
            if not is_transfer(category, name):
                groups[(item, account, name, amount)].append(posted)
        await db.exec_driver_sql("UPDATE bank_transactions SET recurring=false WHERE recurring")
        keys = [(*key, day) for key, dates in groups.items() for day in monthly_payment_dates(dates)]
        if keys:
            await db.exec_driver_sql(
                """UPDATE bank_transactions SET recurring=true WHERE NOT pending
                AND (item,account,lower(name),amount,posted)=(%s,%s,%s,%s,%s)""",
                keys,
            )


async def initialize(ctx):
    await require_migration()


class WorkerSettings:
    on_startup = initialize
    redis_settings = RedisSettings.from_dsn(os.getenv("REDIS_URL", "redis://localhost:6379"))
    functions = [sync_bank]
    cron_jobs = [
        cron(refresh, second={0, 30}, run_at_startup=True),
        cron(recurring, minute=5, run_at_startup=True),
    ]
    keep_result = 0
