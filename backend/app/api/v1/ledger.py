"""Double-entry ledger & SAK EMKM report endpoints."""

from datetime import date
import uuid

from fastapi import APIRouter, Header, HTTPException, Query, status

from app.db.repository import ledger_repo
from app.schemas.ledger import (
    AccountResponse,
    CashFlowResponse,
    CreateAccountRequest,
    CreateJournalRequest,
    JournalLineResponse,
    JournalResponse,
    ProfitLossLineItem,
    ProfitLossResponse,
    ReverseJournalRequest,
    TrialBalanceResponse,
    TrialBalanceRow,
)
from app.services.ledger_engine import (
    JournalRecord,
    LedgerLineInput,
    LedgerValidationError,
    compute_cash_flow,
    compute_profit_loss,
    compute_trial_balance,
)

router = APIRouter(prefix="/ledger", tags=["ledger"])

DEMO_WORKSPACE_ID = uuid.UUID("00000000-0000-4000-8000-000000000001")


def _resolve_workspace(header_val: str | None) -> uuid.UUID:
    if not header_val or not header_val.strip():
        return DEMO_WORKSPACE_ID
    try:
        return uuid.UUID(header_val.strip())
    except ValueError as exc:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Header X-Workspace-Id harus berupa UUID valid.",
        ) from exc


def _to_journal_response(record: JournalRecord, *, deduplicated: bool = False) -> JournalResponse:
    return JournalResponse(
        id=record.id,
        entry_date=record.entry_date,
        description=record.description,
        idempotency_key=record.idempotency_key,
        reversed_of_id=record.reversed_of_id,
        deduplicated=deduplicated,
        lines=[
            JournalLineResponse(
                id=ln.id,
                account_id=ln.account_id,
                account_code=ln.account_code,
                account_name=ln.account_name,
                debit=ln.debit,
                credit=ln.credit,
            )
            for ln in record.lines
        ],
    )


@router.get("/accounts", response_model=list[AccountResponse])
async def list_accounts(
    x_workspace_id: str | None = Header(default=None),
) -> list[AccountResponse]:
    user_id = _resolve_workspace(x_workspace_id)
    accounts = await ledger_repo.list_accounts(user_id)
    return [AccountResponse(id=a.id, code=a.code, name=a.name, type=a.type) for a in accounts]


@router.post("/accounts", response_model=AccountResponse, status_code=status.HTTP_201_CREATED)
async def create_account(
    payload: CreateAccountRequest,
    x_workspace_id: str | None = Header(default=None),
) -> AccountResponse:
    user_id = _resolve_workspace(x_workspace_id)
    try:
        acc = await ledger_repo.create_account(
            user_id=user_id,
            code=payload.code,
            name=payload.name,
            acc_type=payload.type,
        )
    except LedgerValidationError as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc)) from exc
    return AccountResponse(id=acc.id, code=acc.code, name=acc.name, type=acc.type)


@router.get("/journals", response_model=list[JournalResponse])
async def list_journals(
    x_workspace_id: str | None = Header(default=None),
) -> list[JournalResponse]:
    user_id = _resolve_workspace(x_workspace_id)
    journals = await ledger_repo.list_journals(user_id)
    return [_to_journal_response(j) for j in journals]


@router.post("/journals", response_model=JournalResponse, status_code=status.HTTP_201_CREATED)
async def create_journal(
    payload: CreateJournalRequest,
    x_workspace_id: str | None = Header(default=None),
) -> JournalResponse:
    user_id = _resolve_workspace(x_workspace_id)
    try:
        record, deduplicated = await ledger_repo.create_journal(
            user_id=user_id,
            entry_date=payload.entry_date,
            description=payload.description,
            idempotency_key=payload.idempotency_key,
            lines=[
                LedgerLineInput(account_id=ln.account_id, debit=ln.debit, credit=ln.credit)
                for ln in payload.lines
            ],
        )
    except LedgerValidationError as exc:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
            detail=str(exc),
        ) from exc
    return _to_journal_response(record, deduplicated=deduplicated)


@router.post(
    "/journals/{journal_id}/reverse",
    response_model=JournalResponse,
    status_code=status.HTTP_201_CREATED,
)
async def reverse_journal(
    journal_id: uuid.UUID,
    payload: ReverseJournalRequest | None = None,
    x_workspace_id: str | None = Header(default=None),
) -> JournalResponse:
    user_id = _resolve_workspace(x_workspace_id)
    rev_date = payload.reversal_date if payload and payload.reversal_date else date.today()
    try:
        record = await ledger_repo.reverse_journal(
            user_id=user_id,
            journal_id=journal_id,
            reversal_date=rev_date,
        )
    except LedgerValidationError as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc)) from exc
    return _to_journal_response(record)


@router.get("/reports/trial-balance", response_model=TrialBalanceResponse)
async def get_trial_balance(
    x_workspace_id: str | None = Header(default=None),
) -> TrialBalanceResponse:
    user_id = _resolve_workspace(x_workspace_id)
    accounts = await ledger_repo.list_accounts(user_id)
    journals = await ledger_repo.list_journals(user_id)
    report = compute_trial_balance(accounts, journals)
    return TrialBalanceResponse(
        rows=[TrialBalanceRow(**row.__dict__) for row in report.rows],
        total_debit=report.total_debit,
        total_credit=report.total_credit,
        is_balanced=report.is_balanced,
    )


@router.get("/reports/profit-loss", response_model=ProfitLossResponse)
async def get_profit_loss(
    date_from: date = Query(..., alias="from"),
    date_to: date = Query(..., alias="to"),
    x_workspace_id: str | None = Header(default=None),
) -> ProfitLossResponse:
    user_id = _resolve_workspace(x_workspace_id)
    accounts = await ledger_repo.list_accounts(user_id)
    journals = await ledger_repo.list_journals(user_id)
    try:
        report = compute_profit_loss(accounts, journals, date_from, date_to)
    except LedgerValidationError as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc)) from exc
    return ProfitLossResponse(
        period_from=report.period_from,
        period_to=report.period_to,
        revenues=[ProfitLossLineItem(**item.__dict__) for item in report.revenues],
        expenses=[ProfitLossLineItem(**item.__dict__) for item in report.expenses],
        total_revenue=report.total_revenue,
        total_expense=report.total_expense,
        net_profit=report.net_profit,
    )


@router.get("/reports/cash-flow", response_model=CashFlowResponse)
async def get_cash_flow(
    date_from: date = Query(..., alias="from"),
    date_to: date = Query(..., alias="to"),
    x_workspace_id: str | None = Header(default=None),
) -> CashFlowResponse:
    user_id = _resolve_workspace(x_workspace_id)
    accounts = await ledger_repo.list_accounts(user_id)
    journals = await ledger_repo.list_journals(user_id)
    try:
        report = compute_cash_flow(accounts, journals, date_from, date_to)
    except LedgerValidationError as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc)) from exc
    return CashFlowResponse(**report.__dict__)
