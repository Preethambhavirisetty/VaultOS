import hashlib
import json
import re
from datetime import date
from decimal import Decimal


def minor(value: Decimal | int | str | None) -> int | None:
    if value is None:
        return None
    scaled = Decimal(value) * 100
    if not scaled.is_finite() or scaled != scaled.to_integral_value() or abs(scaled) > 2**53 - 1:
        raise ValueError("Expected a USD amount with at most two decimal places.")
    return int(scaled)


def is_transfer(category: str | None, description: str = "") -> bool:
    if category:
        return category.startswith(("TRANSFER_", "LOAN_PAYMENTS_CREDIT_CARD_PAYMENT"))
    return bool(
        re.search(
            r"\b(?:transfer (?:to|from) (?:checking|savings)|credit card payment|payment thank you)\b",
            description,
            re.I,
        )
    )


def import_id(account: str, reference: str) -> str:
    return hashlib.sha256(json.dumps([account, reference]).encode()).hexdigest()


def monthly_payment_dates(dates: list[date]) -> set[date]:
    ordered = sorted(set(dates))
    matches: set[date] = set()
    for first, second, third in zip(ordered, ordered[1:], ordered[2:]):
        if 26 <= (second - first).days <= 35 and 26 <= (third - second).days <= 35:
            matches.update((first, second, third))
    return matches
