import time
from contextlib import asynccontextmanager
from uuid import uuid4

from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from loguru import logger

from backend.core.config import allowed_origins
from backend.core.middleware import local_boundary
from backend.repositories.ledger import ledger
from backend.routers import (
    assets,
    billing,
    narration,
    reports,
    site,
    workspace,
    writing,
)


@asynccontextmanager
async def lifespan(app: FastAPI):
    with ledger():
        pass
    logger.info("MovieLabs backend ready")
    yield


def create_app() -> FastAPI:
    app = FastAPI(title="Movie Labs", version="1.0.0", lifespan=lifespan)
    app.add_middleware(
        CORSMiddleware,
        allow_origins=allowed_origins(),
        allow_methods=["GET", "POST", "PUT", "DELETE"],
        allow_headers=["Content-Type"],
    )
    app.middleware("http")(local_boundary)

    @app.middleware("http")
    async def access_log(request: Request, call_next):
        request_id = uuid4().hex
        started = time.monotonic()
        status = 500
        try:
            response = await call_next(request)
            status = response.status_code
            response.headers["X-Request-ID"] = request_id
            return response
        finally:
            route = request.scope.get("route")
            logger.info(
                "{} {} {} in {:.1f} ms request_id={}",
                request.method,
                getattr(route, "path", "unmatched"),
                status,
                (time.monotonic() - started) * 1000,
                request_id,
            )

    for module in (billing, workspace, assets, writing, narration, reports, site):
        app.include_router(module.router)
    return app


app = create_app()
