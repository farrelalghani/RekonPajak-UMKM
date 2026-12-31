"""FastAPI entrypoint for RekonPajak UMKM."""

from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.api.v1.router import api_router
from app.core.config import get_settings
from app.db.database import dispose_engine


@asynccontextmanager
async def lifespan(_app: FastAPI):
    yield
    await dispose_engine()


def create_app() -> FastAPI:
    settings = get_settings()
    app = FastAPI(
        title=settings.app_name,
        version=settings.app_version,
        description=(
            "API Simulator PPh Final UMKM 0.5% (PP 55/2022, PP 20/2026 & PMK 37/2025) "
            "dan Immutable Double-Entry Ledger SAK EMKM."
        ),
        lifespan=lifespan,
    )
    app.add_middleware(
        CORSMiddleware,
        allow_origins=settings.cors_origin_list,
        allow_credentials=False,
        allow_methods=["GET", "POST", "OPTIONS"],
        allow_headers=["Content-Type", "Accept", "X-Workspace-Id"],
    )
    app.include_router(api_router)
    return app


app = create_app()
