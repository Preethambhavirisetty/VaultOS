from datetime import date, timedelta
from decimal import Decimal

import pytest

from backend.app.services.ledger import import_id, is_transfer, minor, monthly_payment_dates
from backend.app.services.statements import parse_statement


@pytest.mark.parametrize(
    "raw,expected", [("0", 0), ("0.01", 1), ("-123.45", -12345), ("9000.00", 900000)]
)
def test_minor(raw, expected):
    assert minor(Decimal(raw)) == expected


@pytest.mark.parametrize("raw", ["NaN", "Infinity", "0.001", "999999999999999999"])
def test_invalid_minor(raw):
    with pytest.raises(ValueError):
        minor(raw)


@pytest.mark.parametrize(
    "category,expected",
    [
        (None, False),
        ("TRANSFER_IN_ACCOUNT_TRANSFER", True),
        ("TRANSFER_OUT", True),
        ("LOAN_PAYMENTS_CREDIT_CARD_PAYMENT", True),
        ("INCOME_WAGES", False),
        ("FOOD_AND_DRINK", False),
    ],
)
def test_transfers(category, expected):
    assert is_transfer(category) == expected


@pytest.mark.parametrize(
    "intervals,expected",
    [
        ([], False),
        ([30], False),
        ([28, 31], True),
        ([35, 26], True),
        ([25, 30], False),
        ([31, 36], False),
        ([7, 7], False),
        ([30, 0], False),
    ],
)
def test_cadence(intervals, expected):
    dates = [date(2026, 1, 1)]
    for interval in intervals:
        dates.append(dates[-1] + timedelta(days=interval))
    assert bool(monthly_payment_dates(dates[::-1])) == expected


def test_duplicate_rows_and_separate_accounts():
    header = "id,date,name,amount\n"
    row = "A,2026-03-01,Shop,-3.14\n"
    assert parse_statement("csv", header + row * 2, "daily") == [
        (import_id("daily", "A"), date(2026, 3, 1), "Shop", 314)
    ]
    assert import_id("daily", "A") != import_id("savings", "A")
    with pytest.raises(ValueError):
        parse_statement("csv", header + row + row.replace("3.14", "4.14"), "daily")


@pytest.mark.parametrize(
    "name,expected",
    [
        ("Transfer to Savings 1234", True),
        ("CREDIT CARD PAYMENT", True),
        ("book transfer fee", False),
        ("Payroll direct deposit", False),
        ("Costco", False),
    ],
)
def test_uncategorized_transfers(name, expected):
    assert is_transfer(None, name) == expected


def test_recurring_history_keeps_completed_runs_only():
    run = [date(2020, month, 1) for month in (1, 2, 3)]
    assert monthly_payment_dates([*run, date(2026, 12, 1)]) == set(run)
