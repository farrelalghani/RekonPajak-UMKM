"""100% coverage unit tests for double-entry ledger engine & SAK EMKM reports."""

import uuid
from datetime import date

import pytest

from app.services.ledger_engine import (
    DEFAULT_COA,
    AccountRecord,
    JournalRecord,
    LedgerLineInput,
    LedgerLineRecord,
    LedgerValidationError,
    build_reversal_lines,
    compute_cash_flow,
    compute_profit_loss,
    compute_trial_balance,
    validate_journal_lines,
)


def _sample_accounts() -> tuple[list[AccountRecord], dict[str, AccountRecord]]:
    user_id = uuid.UUID("00000000-0000-4000-8000-000000000001")
    accounts = [
        AccountRecord(id=uuid.uuid5(user_id, code), user_id=user_id, code=code, name=name, type=t)
        for code, name, t in DEFAULT_COA
    ]
    return accounts, {acc.code: acc for acc in accounts}


def _make_journal(
    entry_date: date,
    desc: str,
    pairs: list[tuple[AccountRecord, int, int]],
) -> JournalRecord:
    user_id = pairs[0][0].user_id
    return JournalRecord(
        id=uuid.uuid4(),
        user_id=user_id,
        idempotency_key=None,
        entry_date=entry_date,
        description=desc,
        reversed_of_id=None,
        lines=[
            LedgerLineRecord(
                id=uuid.uuid4(),
                account_id=acc.id,
                account_code=acc.code,
                account_name=acc.name,
                debit=dr,
                credit=cr,
            )
            for acc, dr, cr in pairs
        ],
    )


def test_validate_journal_lines_accepts_balanced():
    accounts, by_code = _sample_accounts()
    valid_ids = {a.id for a in accounts}
    dr, cr = validate_journal_lines(
        [
            LedgerLineInput(by_code["101"].id, debit=1_000_000, credit=0),
            LedgerLineInput(by_code["401"].id, debit=0, credit=850_000),
            LedgerLineInput(by_code["201"].id, debit=0, credit=150_000),
        ],
        valid_ids,
    )
    assert dr == 1_000_000
    assert cr == 1_000_000


def test_validate_journal_lines_rejects_invalid_cases():
    accounts, by_code = _sample_accounts()
    valid_ids = {a.id for a in accounts}

    with pytest.raises(LedgerValidationError, match="minimal 2 baris"):
        validate_journal_lines([LedgerLineInput(by_code["101"].id, 100, 0)], valid_ids)

    with pytest.raises(LedgerValidationError, match="tidak ditemukan"):
        validate_journal_lines(
            [LedgerLineInput(uuid.uuid4(), 100, 0), LedgerLineInput(by_code["401"].id, 0, 100)],
            valid_ids,
        )

    with pytest.raises(LedgerValidationError, match="negatif"):
        validate_journal_lines(
            [LedgerLineInput(by_code["101"].id, -1, 0), LedgerLineInput(by_code["401"].id, 0, 1)],
            valid_ids,
        )

    with pytest.raises(LedgerValidationError, match="tepat satu kolom"):
        validate_journal_lines(
            [
                LedgerLineInput(by_code["101"].id, 100, 100),
                LedgerLineInput(by_code["401"].id, 0, 0),
            ],
            valid_ids,
        )

    with pytest.raises(LedgerValidationError, match="tidak seimbang"):
        validate_journal_lines(
            [
                LedgerLineInput(by_code["101"].id, 1_000, 0),
                LedgerLineInput(by_code["401"].id, 0, 900),
            ],
            valid_ids,
        )


def test_reversal_and_reports_accuracy():
    accounts, by_code = _sample_accounts()
    # Sale: Bank +850k, Marketplace Fee +150k, Revenue 1.000k
    j1 = _make_journal(
        date(2026, 3, 5),
        "Settlement Shopee Maret",
        [
            (by_code["102"], 850_000, 0),
            (by_code["501"], 150_000, 0),
            (by_code["401"], 0, 1_000_000),
        ],
    )
    # Expense paid from Kas: 200k
    j2 = _make_journal(
        date(2026, 3, 10),
        "Iklan TikTok Ads",
        [
            (by_code["502"], 200_000, 0),
            (by_code["101"], 0, 200_000),
        ],
    )
    # Sale outside period (February) to test date filtering
    j_feb = _make_journal(
        date(2026, 2, 15),
        "Penjualan Februari",
        [
            (by_code["101"], 500_000, 0),
            (by_code["401"], 0, 500_000),
        ],
    )
    # Journal with a line referencing unknown account ID (defensive path)
    ghost = AccountRecord(
        id=uuid.uuid4(),
        user_id=by_code["101"].user_id,
        code="999",
        name="Ghost",
        type="ASSET",
    )
    j_ghost = _make_journal(date(2026, 3, 12), "Ghost", [(ghost, 1, 0), (ghost, 0, 1)])

    journals = [j_feb, j1, j2, j_ghost]

    tb = compute_trial_balance(accounts, journals)
    assert tb.is_balanced is True
    assert tb.total_debit == tb.total_credit

    pl = compute_profit_loss(accounts, journals, date(2026, 3, 1), date(2026, 3, 31))
    assert pl.total_revenue == 1_000_000
    assert pl.total_expense == 350_000
    assert pl.net_profit == 650_000

    cf = compute_cash_flow(accounts, journals, date(2026, 3, 1), date(2026, 3, 31))
    assert cf.cash_inflow == 850_000
    assert cf.cash_outflow == 200_000
    assert cf.net_cash_change == 650_000
    # Ending cash includes Feb inflow 500k + Mar net 650k = 1.150k
    assert cf.ending_cash_balance == 1_150_000

    # Reversal swaps debit/credit completely
    rev_lines = build_reversal_lines(j1)
    assert len(rev_lines) == 3
    assert rev_lines[0].credit == 850_000 and rev_lines[0].debit == 0
    assert rev_lines[2].debit == 1_000_000 and rev_lines[2].credit == 0

    with pytest.raises(LedgerValidationError, match="melebihi"):
        compute_profit_loss(accounts, journals, date(2026, 4, 1), date(2026, 3, 1))
    with pytest.raises(LedgerValidationError, match="melebihi"):
        compute_cash_flow(accounts, journals, date(2026, 4, 1), date(2026, 3, 1))
