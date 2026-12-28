from datetime import date, datetime

from pydantic import BaseModel


class Profile(BaseModel):
    name: str


class Success(BaseModel):
    ok: bool


class Link(BaseModel):
    link_token: str


class Connection(BaseModel):
    id: str
    synced_at: datetime | None
    issue: str | None
    needs_login: bool


class Account(BaseModel):
    account_key: str | None = None
    name: str
    balance: int | None
    currency: str | None
    subtype: str | None
    credit_limit: int | None
    available: int | None


class Transaction(BaseModel):
    account_key: str | None = None
    name: str
    posted: date
    amount: int
    currency: str
    pending: bool
    category: str | None
    account: str | None
    recurring: bool


class Manual(BaseModel):
    bank: str
    nickname: str
    kind: str
    balance: int


class Overview(BaseModel):
    connections: list[Connection]
    accounts: list[Account]
    manual: list[Manual]
    activity: list[Transaction]
