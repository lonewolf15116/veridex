import asyncio
import os
from contextlib import asynccontextmanager, suppress

from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from starlette.datastructures import Headers, MutableHeaders

from app.api.v1.routes_critique import purge_expired, router as critique_router

async def _maintenance():
    while True:
        await asyncio.sleep(60)
        purge_expired()


@asynccontextmanager
async def lifespan(app):
    task = asyncio.create_task(_maintenance())
    try:
        yield
    finally:
        task.cancel()
        with suppress(asyncio.CancelledError):
            await task


app = FastAPI(lifespan=lifespan, title="Veridex", docs_url=None, redoc_url=None, openapi_url=None)
ALLOWED_ORIGINS = ["https://veridex.fyi", "https://www.veridex.fyi"]
# Preview access requires explicit opt-in, independent of old smoke-test settings.
if os.getenv("VERIDEX_ALLOW_EXTRA_ORIGINS") == "1":
    ALLOWED_ORIGINS.extend(o.strip() for o in os.getenv("CORS_ALLOWED_ORIGINS", "").split(",")
                           if o.strip().startswith(("https://", "http://localhost:")))
MAX_BYTES = 256 * 1024
MAX_ACTIVE = 4


class RequestGuard:
    """Bound input before JSON parsing and hold capacity through stream closure."""

    def __init__(self, app):
        self.app = app
        self.active = 0

    async def __call__(self, scope, receive, send):
        if scope["type"] != "http":
            return await self.app(scope, receive, send)

        async def secure(message):
            if message["type"] == "http.response.start":
                headers = MutableHeaders(scope=message)
                headers["Cache-Control"] = "no-store"
                headers["X-Content-Type-Options"] = "nosniff"
                headers["Content-Security-Policy"] = "default-src 'none'; frame-ancestors 'none'"
            await send(message)

        async def reject(code, reason):
            response = JSONResponse({"detail": reason}, status_code=code)
            await response(scope, receive, secure)

        headers = Headers(scope=scope)
        if "origin" in headers and headers["origin"] not in ALLOWED_ORIGINS:
            return await reject(403, "Origin not allowed.")
        if scope["method"] != "POST":
            return await self.app(scope, receive, secure)
        if headers.get("content-type", "").split(";")[0].strip().lower() != "application/json":
            return await reject(415, "Expected JSON.")
        if self.active >= MAX_ACTIVE:
            return await reject(429, "Please retry shortly.")
        self.active += 1
        try:
            body = bytearray()
            try:
                async with asyncio.timeout(15):
                    while True:
                        event = await receive()
                        if event["type"] == "http.disconnect":
                            return
                        chunk = event.get("body", b"")
                        if len(body) + len(chunk) > MAX_BYTES:
                            return await reject(413, "Request too large.")
                        body.extend(chunk)
                        if not event.get("more_body"):
                            break
            except TimeoutError:
                return await reject(408, "Request timed out.")

            pending = True

            async def replay():
                nonlocal pending
                if pending:
                    pending = False
                    return {"type": "http.request", "body": bytes(body), "more_body": False}
                return await receive()

            await self.app(scope, replay, secure)
        finally:
            self.active -= 1


@app.exception_handler(RequestValidationError)
async def invalid_request(request: Request, exc: RequestValidationError):
    return JSONResponse({"detail": "Check the submitted fields and lengths."}, status_code=422)


app.add_middleware(RequestGuard)
app.add_middleware(CORSMiddleware, allow_origins=ALLOWED_ORIGINS,
                   allow_methods=["POST", "GET"], allow_headers=["Content-Type"])
app.include_router(critique_router, prefix="/api/v1")


@app.get("/health")
def health():
    return {"status": "ok"}
