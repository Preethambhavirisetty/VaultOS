import asyncio
import os
import secrets
from contextlib import asynccontextmanager

from argon2 import PasswordHasher
from argon2.exceptions import VerifyMismatchError
from fastapi import Cookie, FastAPI, Request, Response
from fastapi.exceptions import RequestValidationError
from pydantic import BaseModel, EmailStr, Field
from starlette.exceptions import HTTPException

from backend.app.api.banking import router as bank_router
from backend.app.models.database import engine, require_migration
from backend.app.schemas.contracts import Profile, Success
from backend.app.services.session import current_profile, digest, start_session
from backend.errors import Failure, error_response


@asynccontextmanager
async def lifespan(app):
    await require_migration()
    try:
        yield
    finally:
        await engine.dispose()


app = FastAPI(lifespan=lifespan)
hasher = PasswordHasher()
dummy_hash = hasher.hash(secrets.token_urlsafe())
origin = os.getenv("APP_ORIGIN", "http://localhost:5173").rstrip("/")
cookie = "finance_session"


@app.middleware("http")
async def protect_requests(request: Request, call_next):
    request.state.request_id = secrets.token_hex(12)
    try:
        if request.method == "POST" and request.headers.get("origin") != origin:
            raise Failure(403, "invalid_origin", "Open the app at its original address and retry.")
        response = await call_next(request)
    except Exception as exc:
        response = error_response(request, exc)
    response.headers["X-Request-ID"] = request.state.request_id
    response.headers["Cache-Control"] = "no-store"
    return response


@app.exception_handler(RequestValidationError)
async def invalid_input(request, exc):
    field = exc.errors()[0]["loc"][-1]
    messages = {"email": "Enter a valid email address.", "token": "Open a fresh setup link."}
    if field == "password" and request.url.path == "/api/register":
        message = "Choose a password between 15 and 256 characters."
    else:
        message = messages.get(field, "Check the form fields and try again.")
    return error_response(request, Failure(422, "invalid_input", message))


@app.exception_handler(HTTPException)
async def http_error(request, exc):
    response = error_response(request, Failure(exc.status_code, "http_error", str(exc.detail)))
    response.headers.update(exc.headers or {})
    return response


class Credentials(BaseModel):
    email: EmailStr
    password: str = Field(min_length=1, max_length=256)


class Registration(Credentials):
    password: str = Field(min_length=15, max_length=256)


@app.post("/api/register", response_model=Profile)
async def register(data: Registration, response: Response):
    async with engine.begin() as db:
        row = (
            (
                await db.exec_driver_sql(
                    """
            INSERT INTO profiles(name,email,password_hash) VALUES (%s,%s,%s)
            ON CONFLICT (email) DO NOTHING RETURNING name
        """,
                    (
                        secrets.token_hex(16),
                        data.email.lower(),
                        await asyncio.to_thread(hasher.hash, data.password),
                    ),
                )
            )
            .mappings()
            .first()
        )
        if not row:
            raise Failure(
                409, "email_unavailable", "This email cannot be registered. Try signing in."
            )
        return await start_session(db, response, row["name"])


@app.post("/api/login", response_model=Profile)
async def login(data: Credentials, response: Response):
    async with engine.begin() as db:
        row = (
            (
                await db.exec_driver_sql(
                    """
            SELECT *, retry_after > now() AS locked FROM profiles
            WHERE email=%s AND password_hash IS NOT NULL FOR UPDATE
        """,
                    (data.email.lower(),),
                )
            )
            .mappings()
            .first()
        )
        if row and row["locked"]:
            raise Failure(429, "login_cooldown", "Too many attempts. Try again in 15 minutes.")
        try:
            valid: bool = await asyncio.to_thread(
                hasher.verify, row["password_hash"] if row else dummy_hash, data.password
            )
        except VerifyMismatchError:
            valid = False
        if row and valid:
            await db.exec_driver_sql(
                "UPDATE profiles SET failed_attempts=0, retry_after=NULL WHERE name=%s",
                (row["name"],),
            )
            return await start_session(db, response, row["name"])
        if row:
            await db.exec_driver_sql(
                """
                UPDATE profiles SET failed_attempts=mod(failed_attempts+1, 5),
                retry_after=CASE WHEN failed_attempts=4 THEN now()+interval '15 minutes' END
                WHERE name=%s
            """,
                (row["name"],),
            )
    raise Failure(401, "invalid_credentials", "Email or password is incorrect.")


@app.post("/api/logout", response_model=Success)
async def logout(response: Response, finance_session: str = Cookie(default="")):
    async with engine.begin() as db:
        await db.exec_driver_sql(
            "DELETE FROM sessions WHERE token_hash=%s", (digest(finance_session),)
        )
    response.delete_cookie(cookie)
    return {"ok": True}


app.get("/api/me", response_model=Profile)(current_profile)
app.include_router(bank_router)
