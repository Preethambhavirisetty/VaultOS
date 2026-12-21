from pathlib import Path

from alembic import op

revision = "0001_ledger"
down_revision = None


def upgrade():
    for statement in Path(__file__).with_name("baseline.sql").read_text().split(";"):
        if statement.strip():
            op.execute(statement)
    for table, columns in {
        "bank_accounts": ["balance", "available", "credit_limit"],
        "bank_transactions": ["amount"],
        "manual_accounts": ["balance"],
    }.items():
        for col in columns:
            # Reject unknown precision rather than truncate an existing balance.
            op.execute(f"ALTER TABLE {table} ADD CHECK ({col}*100 = trunc({col}*100))")
            op.execute(f"ALTER TABLE {table} DROP CONSTRAINT {table}_{col}_check")
            op.execute(
                f"ALTER TABLE {table} ALTER COLUMN {col} TYPE bigint USING ({col}*100)::bigint"
            )
    op.execute("ALTER TABLE bank_transactions ADD COLUMN recurring boolean NOT NULL DEFAULT false")
    op.execute("ALTER TABLE bank_items ALTER COLUMN secret DROP NOT NULL")
