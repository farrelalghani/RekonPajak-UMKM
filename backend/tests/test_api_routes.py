"""API v1 integration tests for RekonPajak UMKM."""


async def test_health(async_client):
    resp = await async_client.get("/api/v1/health")
    assert resp.status_code == 200
    assert resp.json()["status"] == "ok"


async def test_tax_simulate_endpoint(async_client):
    resp = await async_client.post(
        "/api/v1/tax/simulate",
        json={
            "year": 2026,
            "taxpayer_type": "OP",
            "monthly_turnovers": [50_000_000] * 12,  # Total 600jt -> 100jt taxable -> 500k tax
        },
    )
    assert resp.status_code == 200
    data = resp.json()
    assert data["total_turnover"] == 600_000_000
    assert data["total_taxable_turnover"] == 100_000_000
    assert data["total_pph_final_gross"] == 500_000
    assert data["billing_code"] == "411128-420"


async def test_tax_simulate_rejects_negative_turnover(async_client):
    resp = await async_client.post(
        "/api/v1/tax/simulate",
        json={
            "year": 2026,
            "taxpayer_type": "OP",
            "monthly_turnovers": [-100] + [0] * 11,
        },
    )
    assert resp.status_code == 422


async def test_ledger_full_lifecycle_idempotency_reversal_and_reports(async_client):
    # 1. Default CoA seeded automatically
    acc_resp = await async_client.get("/api/v1/ledger/accounts")
    assert acc_resp.status_code == 200
    accounts = {a["code"]: a["id"] for a in acc_resp.json()}
    assert {"101", "102", "401", "501", "502"}.issubset(accounts.keys())

    # 2. Reject custom duplicate account code
    dup = await async_client.post(
        "/api/v1/ledger/accounts",
        json={"code": "101", "name": "Duplikat", "type": "ASSET"},
    )
    assert dup.status_code == 400

    # 3. Create custom account
    custom = await async_client.post(
        "/api/v1/ledger/accounts",
        json={"code": "504", "name": "Beban Kemasan", "type": "EXPENSE"},
    )
    assert custom.status_code == 201

    # 4. Reject unbalanced journal
    bad_journal = await async_client.post(
        "/api/v1/ledger/journals",
        json={
            "entry_date": "2026-03-01",
            "description": "Tidak seimbang",
            "lines": [
                {"account_id": accounts["102"], "debit": 100_000, "credit": 0},
                {"account_id": accounts["401"], "debit": 0, "credit": 90_000},
            ],
        },
    )
    assert bad_journal.status_code == 422

    # 5. Create balanced journal with idempotency_key
    payload = {
        "entry_date": "2026-03-05",
        "description": "Rekap Shopee Maret",
        "idempotency_key": "shopee-2026-03",
        "lines": [
            {"account_id": accounts["102"], "debit": 850_000, "credit": 0},
            {"account_id": accounts["501"], "debit": 150_000, "credit": 0},
            {"account_id": accounts["401"], "debit": 0, "credit": 1_000_000},
        ],
    }
    j_resp = await async_client.post("/api/v1/ledger/journals", json=payload)
    assert j_resp.status_code == 201
    journal_id = j_resp.json()["id"]
    assert j_resp.json()["deduplicated"] is False

    # Replay same idempotency key -> deduplicated
    j_dup = await async_client.post("/api/v1/ledger/journals", json=payload)
    assert j_dup.status_code == 201
    assert j_dup.json()["id"] == journal_id
    assert j_dup.json()["deduplicated"] is True

    # 6. Reports before reversal
    pl = await async_client.get("/api/v1/ledger/reports/profit-loss?from=2026-03-01&to=2026-03-31")
    assert pl.status_code == 200
    assert pl.json()["total_revenue"] == 1_000_000
    assert pl.json()["total_expense"] == 150_000
    assert pl.json()["net_profit"] == 850_000

    cf = await async_client.get("/api/v1/ledger/reports/cash-flow?from=2026-03-01&to=2026-03-31")
    assert cf.status_code == 200
    assert cf.json()["ending_cash_balance"] == 850_000

    tb = await async_client.get("/api/v1/ledger/reports/trial-balance")
    assert tb.status_code == 200
    assert tb.json()["is_balanced"] is True

    # 7. Reverse journal (immutable reversal, no hard delete)
    rev = await async_client.post(
        f"/api/v1/ledger/journals/{journal_id}/reverse",
        json={"reversal_date": "2026-03-06"},
    )
    assert rev.status_code == 201
    assert rev.json()["reversed_of_id"] == journal_id

    # Double reversal blocked
    rev_again = await async_client.post(f"/api/v1/ledger/journals/{journal_id}/reverse")
    assert rev_again.status_code == 400

    # Net profit after reversal becomes 0
    pl_after = await async_client.get(
        "/api/v1/ledger/reports/profit-loss?from=2026-03-01&to=2026-03-31"
    )
    assert pl_after.json()["net_profit"] == 0

    # Invalid workspace header
    bad_ws = await async_client.get(
        "/api/v1/ledger/accounts",
        headers={"X-Workspace-Id": "not-a-uuid"},
    )
    assert bad_ws.status_code == 400
