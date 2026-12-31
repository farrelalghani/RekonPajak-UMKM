"""Double-entry ledger and SAK EMKM report schemas."""

from datetime import date
from typing import Literal
import uuid

from pydantic import BaseModel, Field

AccountTypeLiteral = Literal["ASSET", "LIABILITY", "EQUITY", "REVENUE", "EXPENSE"]


class CreateAccountRequest(BaseModel):
    code: str = Field(..., min_length=2, max_length=20)
    name: str = Field(..., min_length=2, max_length=100)
    type: AccountTypeLiteral


class AccountResponse(BaseModel):
    id: uuid.UUID
    code: str
    name: str
    type: AccountTypeLiteral


class JournalLinePayload(BaseModel):
    account_id: uuid.UUID
    debit: int = Field(default=0, ge=0)
    credit: int = Field(default=0, ge=0)


class CreateJournalRequest(BaseModel):
    entry_date: date
    description: str = Field(..., min_length=2, max_length=250)
    idempotency_key: str | None = Field(default=None, max_length=100)
    lines: list[JournalLinePayload] = Field(..., min_length=2)


class JournalLineResponse(BaseModel):
    id: uuid.UUID
    account_id: uuid.UUID
    account_code: str
    account_name: str
    debit: int
    credit: int


class JournalResponse(BaseModel):
    id: uuid.UUID
    entry_date: date
    description: str
    idempotency_key: str | None = None
    reversed_of_id: uuid.UUID | None = None
    deduplicated: bool = False
    lines: list[JournalLineResponse]


class ReverseJournalRequest(BaseModel):
    reversal_date: date | None = None


class TrialBalanceRow(BaseModel):
    account_code: str
    account_name: str
    account_type: AccountTypeLiteral
    debit_total: int
    credit_total: int
    balance: int


class TrialBalanceResponse(BaseModel):
    rows: list[TrialBalanceRow]
    total_debit: int
    total_credit: int
    is_balanced: bool


class ProfitLossLineItem(BaseModel):
    account_code: str
    account_name: str
    amount: int


class ProfitLossResponse(BaseModel):
    period_from: date
    period_to: date
    revenues: list[ProfitLossLineItem]
    expenses: list[ProfitLossLineItem]
    total_revenue: int
    total_expense: int
    net_profit: int


class CashFlowResponse(BaseModel):
    period_from: date
    period_to: date
    cash_inflow: int
    cash_outflow: int
    net_cash_change: int
    ending_cash_balance: int
