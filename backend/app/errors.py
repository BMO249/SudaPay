"""One error format for the whole API.

Every error response looks like:
    {"error": {"code": "INSUFFICIENT_BALANCE", "message": "Your balance is not enough."}}

The frontend shows its own Arabic or English text for each code.
The English message here is a fallback and helps when reading /docs.
"""
from fastapi import FastAPI, Request, status
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from starlette.exceptions import HTTPException as StarletteHTTPException


class AppError(Exception):
    def __init__(self, code: str, message: str, status_code: int = 400, extra: dict | None = None):
        self.code = code
        self.message = message
        self.status_code = status_code
        self.extra = extra or {}


def _body(code: str, message: str, extra: dict | None = None) -> dict:
    err = {"code": code, "message": message}
    if extra:
        err.update(extra)
    return {"error": err}


def register_error_handlers(app: FastAPI) -> None:
    @app.exception_handler(AppError)
    async def app_error(_: Request, exc: AppError):
        return JSONResponse(_body(exc.code, exc.message, exc.extra), status_code=exc.status_code)

    @app.exception_handler(RequestValidationError)
    async def validation_error(_: Request, exc: RequestValidationError):
        fields = []
        for e in exc.errors():
            loc = [str(p) for p in e.get("loc", []) if p not in ("body", "query", "path")]
            msg = str(e.get("msg", "Invalid value")).removeprefix("Value error, ")
            fields.append({"field": ".".join(loc), "message": msg})
        first = fields[0]["message"] if fields else "Invalid input"
        return JSONResponse(
            _body("VALIDATION_ERROR", first, {"fields": fields}),
            status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
        )

    @app.exception_handler(StarletteHTTPException)
    async def http_error(_: Request, exc: StarletteHTTPException):
        codes = {401: "UNAUTHORIZED", 403: "FORBIDDEN", 404: "NOT_FOUND", 405: "METHOD_NOT_ALLOWED"}
        code = codes.get(exc.status_code, "HTTP_ERROR")
        return JSONResponse(_body(code, str(exc.detail)), status_code=exc.status_code)
