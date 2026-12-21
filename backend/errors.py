from fastapi.responses import JSONResponse
from psycopg import InterfaceError, OperationalError
from psycopg.errors import UndefinedTable
from sqlalchemy.exc import OperationalError as DatabaseUnavailable


class Failure(Exception):
    def __init__(self, status, code, message):
        super().__init__(message)
        self.status = status
        self.code = code
        self.message = message


def classify(exc):
    if isinstance(exc, Failure):
        return exc
    if isinstance(exc, (OperationalError, InterfaceError, UndefinedTable, DatabaseUnavailable)):
        return Failure(
            503,
            "database_unavailable",
            "The service is temporarily unavailable. Please try again later.",
        )
    return Failure(500, "internal_error", "Something went wrong. Please try again.")


def error_response(request, exc):
    failure = classify(exc)
    # Future logging can correlate this code and request ID without recording inputs.
    request.state.error_code = failure.code
    return JSONResponse(
        {"code": failure.code, "detail": failure.message, "request_id": request.state.request_id},
        status_code=failure.status,
    )
