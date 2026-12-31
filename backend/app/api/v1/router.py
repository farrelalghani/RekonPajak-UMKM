"""Aggregated API v1 router."""

from fastapi import APIRouter

from app.api.v1 import health, ledger, tax

api_router = APIRouter(prefix="/api/v1")
api_router.include_router(health.router)
api_router.include_router(tax.router)
api_router.include_router(ledger.router)
