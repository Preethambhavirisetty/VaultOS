import os

from sqlalchemy.engine import make_url
from sqlalchemy.ext.asyncio import create_async_engine

url = make_url(os.getenv("DATABASE_URL", "postgresql:///vaulyos")).set(
    drivername="postgresql+psycopg"
)
engine = create_async_engine(url, pool_pre_ping=True)


async def require_migration():
    """Older schemas store dollars in the same columns that now hold cents."""
    async with engine.connect() as db:
        installed = (
            await db.exec_driver_sql("SELECT to_regclass('alembic_version') IS NOT NULL")
        ).scalar_one()
        if installed:
            revisions = (
                (await db.exec_driver_sql("SELECT version_num FROM alembic_version"))
                .scalars()
                .all()
            )
            if "0001_ledger" in revisions:
                return
    raise RuntimeError("Apply the backend Alembic migrations before starting VaulyOS.")
