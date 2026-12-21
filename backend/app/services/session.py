import hashlib
import os
from datetime import UTC, datetime, timedelta
from secrets import token_urlsafe

import jwt
from fastapi import Cookie

from backend.app.models.database import engine
from backend.errors import Failure


def signing_key():
    key = os.getenv("JWT_SECRET", "")
    if len(key) < 32:
        raise Failure(503, "auth_unconfigured", "Configure the server signing key.")
    return key


def digest(token):
    return hashlib.sha256(token.encode()).hexdigest()


async def start_session(db, response, name):
    token = jwt.encode(
        {"sub": name, "jti": token_urlsafe(24), "exp": datetime.now(UTC) + timedelta(days=7)},
        signing_key(),
        algorithm="HS256",
    )
    await db.exec_driver_sql("DELETE FROM sessions WHERE expires <= now()")
    await db.exec_driver_sql(
        "INSERT INTO sessions VALUES (%s,%s,now()+interval '7 days')", (digest(token), name)
    )
    response.set_cookie(
        "finance_session", token, max_age=604800, secure=True, httponly=True, samesite="strict"
    )
    return {"name": name}


async def current_profile(finance_session: str = Cookie(default="")):
    denied = Failure(401, "session_required", "Please sign in.")
    if not finance_session:
        raise denied
    try:
        claims = jwt.decode(
            finance_session,
            signing_key(),
            algorithms=["HS256"],
            options={"require": ["exp", "sub", "jti"]},
        )
    except jwt.InvalidTokenError:
        raise denied from None
    async with engine.connect() as db:
        row = (
            (
                await db.exec_driver_sql(
                    "SELECT profile AS name FROM sessions WHERE token_hash=%s AND profile=%s AND expires>now()",
                    (digest(finance_session), claims["sub"]),
                )
            )
            .mappings()
            .first()
        )
    if not row:
        raise denied
    return dict(row)
