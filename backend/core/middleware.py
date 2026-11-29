from fastapi import Request, Response
from starlette.concurrency import run_in_threadpool

from backend.core.config import allowed_origins
from backend.core.identity import member
from backend.services import accounts


async def local_boundary(request: Request, call_next):
    # Bind to loopback. Reject cross-origin writes even when no CORS preflight occurs.
    origin = request.headers.get("origin")
    from urllib.parse import urlsplit

    if (
        origin
        and origin not in allowed_origins()
        and urlsplit(origin).netloc != request.headers.get("host")
    ):
        return Response("Cross-origin requests are not allowed", status_code=403)
    account = await run_in_threadpool(
        accounts.identity, request.cookies.get("studio_session")
    )
    public = {
        "/api/health",
        "/api/billing/plans",
        "/api/billing/login",
        "/api/billing/webhook",
    }
    if (
        not account
        and request.url.path.startswith("/api/")
        and request.url.path not in public
    ):
        return Response(
            '{"detail":"Sign in with your pilot access code."}',
            status_code=401,
            media_type="application/json",
        )
    token = member.set(account or "local")
    try:
        response = await call_next(request)
    finally:
        member.reset(token)
    response.headers["X-Content-Type-Options"] = "nosniff"
    return response
