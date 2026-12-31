"""Shared pytest fixtures for RekonPajak UMKM backend tests."""

import pytest
from httpx import ASGITransport, AsyncClient

from app.db.repository import ledger_repo
from app.main import app


@pytest.fixture(autouse=True)
def reset_ledger_memory():
    ledger_repo.reset_memory()
    yield
    ledger_repo.reset_memory()


@pytest.fixture
async def async_client():
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://testserver") as client:
        yield client
