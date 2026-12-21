from decimal import Decimal

import httpx
import pytest

from backend.app.services import provider


@pytest.mark.asyncio
async def test_sdk_sandbox_request_preserves_decimal(monkeypatch):
    transport = httpx.MockTransport(
        lambda request: httpx.Response(
            200,
            json={
                "accounts": [
                    {
                        "account_id": "a",
                        "balances": {
                            "available": None,
                            "current": 0.29,
                            "iso_currency_code": "USD",
                        },
                        "name": "Checking",
                        "type": "depository",
                    }
                ],
                "item": {"item_id": "i", "available_products": [], "billed_products": []},
                "request_id": "r",
            },
        )
    )
    original = httpx.AsyncClient
    monkeypatch.setattr(
        provider.httpx, "AsyncClient", lambda **kw: original(transport=transport, **kw)
    )
    monkeypatch.setenv("PLAID_ENV", "sandbox")
    monkeypatch.setenv("PLAID_CLIENT_ID", "test")
    monkeypatch.setenv("PLAID_SECRET", "test")
    result = await provider.plaid_request("accounts/get", access_token="sandbox-test")
    assert result["accounts"][0]["balances"]["current"] == Decimal("0.29")
