import csv
from datetime import date
from decimal import Decimal
from io import BytesIO, StringIO

from ofxparse import OfxParser

from .ledger import import_id, minor


def parse_statement(kind: str, text: str, account: str):
    """Statement convention: deposits positive, purchases negative."""
    if kind == "csv":
        reader = csv.DictReader(StringIO(text.lstrip("\ufeff")))
        if not {"id", "date", "name", "amount"}.issubset(reader.fieldnames or []):
            raise ValueError("Expected CSV columns id,date,name,amount.")
        rows = [
            (r["id"], date.fromisoformat(r["date"]), r["name"], Decimal(r["amount"]))
            for r in reader
        ]
    else:
        statement = OfxParser.parse(BytesIO(text.encode()), fail_fast=True)
        if len(statement.accounts) != 1 or statement.account.statement.currency.upper() != "USD":
            raise ValueError("Import one USD account per statement.")
        rows = [
            (r.id, r.date.date(), r.payee or r.memo, r.amount)
            for r in statement.account.statement.transactions
        ]
    result: dict[str, tuple[str, date, str, int | None]] = {}
    for reference, day, name, value in rows:
        if not reference or not name:
            raise ValueError("Each transaction needs a name and reference.")
        key = import_id(account, reference)
        entry = (key, day, name, minor(-value))
        if key in result and result[key] != entry:
            raise ValueError("Conflicting transaction references.")
        result[key] = entry
    if not result:
        raise ValueError("Empty statement.")
    return list(result.values())
