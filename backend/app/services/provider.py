import os
from decimal import Decimal

import httpx
from plaid.client import AsyncPlaid
from plaid.core.api_error import ApiError
from plaid.environment import PlaidEnvironment

from backend.errors import Failure


async def plaid_request(endpoint, **fields):
    env = os.getenv("PLAID_ENV", "sandbox")
    if env not in {"sandbox", "production"} or not all(
        os.getenv(k) for k in ("PLAID_SECRET", "PLAID_CLIENT_ID")
    ):
        raise Failure(503, "provider_unconfigured", "Configure the bank connection credentials.")
    async with httpx.AsyncClient(timeout=20) as transport:
        sdk = AsyncPlaid(
            environment=PlaidEnvironment[env.upper()],
            client_id=os.environ["PLAID_CLIENT_ID"],
            secret=os.environ["PLAID_SECRET"],
            httpx_client=transport,
        )
        methods = {
            "link/token/create": sdk.link.with_raw_response.create_token,
            "item/public_token/exchange": sdk.item.with_raw_response.exchange_public_token,
            "accounts/get": sdk.accounts.with_raw_response.get,
            "transactions/sync": sdk.transactions.with_raw_response.sync,
        }
        try:
            raw = await methods[endpoint](**fields)
            return raw.response.json(parse_float=Decimal)
        except ApiError as exc:
            if isinstance(exc.body, dict) and exc.body.get("error_code") == "ITEM_LOGIN_REQUIRED":
                raise Failure(409, "bank_login_required", "Renew bank access.") from None
        except httpx.HTTPError:
            pass
    raise Failure(
        503, "provider_unavailable", "Bank request failed. Check your connection and credentials."
    )
