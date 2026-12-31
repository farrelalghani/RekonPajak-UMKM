"""Double-entry ledger validation, immutable reversal, and SAK EMKM report builders."""

from dataclasses import dataclass
from datetime import date
from typing import Literal
import uuid

AccountType = Literal["ASSET", "LIABILITY", "EQUITY", "REVENUE", "EXPENSE"]

DEFAULT_COA: tuple[tuple[str, str, AccountType], ...] = (
    ("101", "Kas Usaha", "ASSET"),
    ("102", "Bank Usaha", "ASSET"),
    ("111", "Piutang Usaha / Dana Tertahan Marketplace", "ASSET"),
    ("201", "Utang Usaha", "LIABILITY"),
    ("301", "Modal Pemilik", "EQUITY"),
    ("302", "Prive Pemilik", "EQUITY"),
    ("401", "Pendapatan Penjualan", "REVENUE"),
    ("501", "Beban Potongan Marketplace", "EXPENSE"),
    ("502", "Beban Operasional & Iklan", "EXPENSE"),
    ("503", "Beban Pajak UMKM (PPh Final)", "EXPENSE"),
)

CASH_ACCOUNT_CODES = frozenset({"101", "102"})


class LedgerValidationError(ValueError):
    """Raised when a journal violates double-entry accounting invariants."""


@dataclass(frozen=True)
class AccountRecord:
    id: uuid.UUID
    user_id: uuid.UUID
    code: str
    name: str
    type: AccountType


@dataclass(frozen=True)
class LedgerLineInput:
    account_id: uuid.UUID
    debit: int
    credit: int


@dataclass(frozen=True)
class LedgerLineRecord:
    id: uuid.UUID
    account_id: uuid.UUID
    account_code: str
    account_name: str
    debit: int
    credit: int


@dataclass(frozen=True)
class JournalRecord:
    id: uuid.UUID
    user_id: uuid.UUID
    idempotency_key: str | None
    entry_date: date
    description: str
    reversed_of_id: uuid.UUID | None
    lines: list[LedgerLineRecord]


@dataclass(frozen=True)
class AccountBalanceRow:
    account_code: str
    account_name: str
    account_type: AccountType
    debit_total: int
    credit_total: int
    balance: int


@dataclass(frozen=True)
class TrialBalanceReport:
    rows: list[AccountBalanceRow]
    total_debit: int
    total_credit: int
    is_balanced: bool


@dataclass(frozen=True)
class ProfitLossLine:
    account_code: str
    account_name: str
    amount: int


@dataclass(frozen=True)
class ProfitLossReport:
    period_from: date
    period_to: date
    revenues: list[ProfitLossLine]
    expenses: list[ProfitLossLine]
    total_revenue: int
    total_expense: int
    net_profit: int


@dataclass(frozen=True)
class CashFlowReport:
    period_from: date
    period_to: date
    cash_inflow: int
    cash_outflow: int
    net_cash_change: int
    ending_cash_balance: int


def validate_journal_lines(
    lines: list[LedgerLineInput],
    valid_account_ids: set[uuid.UUID],
) -> tuple[int, int]:
    """Enforce strict double-entry invariants: >=2 lines, XOR debit/credit, SUM(D)==SUM(C)."""
    if len(lines) < 2:
        raise LedgerValidationError("Jurnal double-entry wajib memiliki minimal 2 baris akun.")

    total_debit = 0
    total_credit = 0

    for line in lines:
        if line.account_id not in valid_account_ids:
            raise LedgerValidationError("Akun pada baris jurnal tidak ditemukan di workspace ini.")
        if line.debit < 0 or line.credit < 0:
            raise LedgerValidationError("Nilai debit dan kredit tidak boleh negatif.")
        has_debit = line.debit > 0
        has_credit = line.credit > 0
        if has_debit == has_credit:
            raise LedgerValidationError(
                "Setiap baris wajib mengisi tepat satu kolom: debit > 0 ATAU credit > 0."
            )
        total_debit += int(line.debit)
        total_credit += int(line.credit)

    if total_debit != total_credit:
        raise LedgerValidationError(
            f"Jurnal tidak seimbang: total debit ({total_debit}) != total kredit ({total_credit})."
        )

    return total_debit, total_credit


def build_reversal_lines(original: JournalRecord) -> list[LedgerLineInput]:
    """Swap debit and credit for every line to produce an immutable counter-journal."""
    return [
        LedgerLineInput(
            account_id=line.account_id,
            debit=line.credit,
            credit=line.debit,
        )
        for line in original.lines
    ]


def compute_trial_balance(
    accounts: list[AccountRecord],
    journals: list[JournalRecord],
) -> TrialBalanceReport:
    """Compute Neraca Saldo across all posted journals."""
    debit_map: dict[uuid.UUID, int] = {acc.id: 0 for acc in accounts}
    credit_map: dict[uuid.UUID, int] = {acc.id: 0 for acc in accounts}

    for journal in journals:
        for line in journal.lines:
            debit_map[line.account_id] = debit_map.get(line.account_id, 0) + line.debit
            credit_map[line.account_id] = credit_map.get(line.account_id, 0) + line.credit

    rows: list[AccountBalanceRow] = []
    total_debit = 0
    total_credit = 0

    for acc in sorted(accounts, key=lambda item: item.code):
        dr = debit_map.get(acc.id, 0)
        cr = credit_map.get(acc.id, 0)
        if acc.type in {"ASSET", "EXPENSE"}:
            balance = dr - cr
        else:
            balance = cr - dr
        total_debit += dr
        total_credit += cr
        rows.append(
            AccountBalanceRow(
                account_code=acc.code,
                account_name=acc.name,
                account_type=acc.type,
                debit_total=dr,
                credit_total=cr,
                balance=balance,
            )
        )

    return TrialBalanceReport(
        rows=rows,
        total_debit=total_debit,
        total_credit=total_credit,
        is_balanced=total_debit == total_credit,
    )


def compute_profit_loss(
    accounts: list[AccountRecord],
    journals: list[JournalRecord],
    period_from: date,
    period_to: date,
) -> ProfitLossReport:
    """Aggregate SAK EMKM Profit & Loss report for an inclusive date range."""
    if period_from > period_to:
        raise LedgerValidationError("Tanggal awal periode tidak boleh melebihi tanggal akhir.")

    account_by_id = {acc.id: acc for acc in accounts}
    totals: dict[uuid.UUID, int] = {}

    for journal in journals:
        if not (period_from <= journal.entry_date <= period_to):
            continue
        for line in journal.lines:
            acc = account_by_id.get(line.account_id)
            if acc is None:
                continue
            if acc.type == "REVENUE":
                totals[acc.id] = totals.get(acc.id, 0) + (line.credit - line.debit)
            elif acc.type == "EXPENSE":
                totals[acc.id] = totals.get(acc.id, 0) + (line.debit - line.credit)

    revenues: list[ProfitLossLine] = []
    expenses: list[ProfitLossLine] = []
    for acc in sorted(accounts, key=lambda item: item.code):
        amount = totals.get(acc.id, 0)
        if amount == 0:
            continue
        if acc.type == "REVENUE":
            revenues.append(
                ProfitLossLine(account_code=acc.code, account_name=acc.name, amount=amount)
            )
        elif acc.type == "EXPENSE":
            expenses.append(
                ProfitLossLine(account_code=acc.code, account_name=acc.name, amount=amount)
            )

    total_rev = sum(item.amount for item in revenues)
    total_exp = sum(item.amount for item in expenses)
    return ProfitLossReport(
        period_from=period_from,
        period_to=period_to,
        revenues=revenues,
        expenses=expenses,
        total_revenue=total_rev,
        total_expense=total_exp,
        net_profit=total_rev - total_exp,
    )


def compute_cash_flow(
    accounts: list[AccountRecord],
    journals: list[JournalRecord],
    period_from: date,
    period_to: date,
) -> CashFlowReport:
    """Compute cash & bank inflows, outflows, and ending balance (accounts 101/102)."""
    if period_from > period_to:
        raise LedgerValidationError("Tanggal awal periode tidak boleh melebihi tanggal akhir.")

    cash_ids = {acc.id for acc in accounts if acc.code in CASH_ACCOUNT_CODES}
    inflow = 0
    outflow = 0
    ending = 0

    for journal in journals:
        for line in journal.lines:
            if line.account_id not in cash_ids:
                continue
            if journal.entry_date <= period_to:
                ending += line.debit - line.credit
            if period_from <= journal.entry_date <= period_to:
                inflow += line.debit
                outflow += line.credit

    return CashFlowReport(
        period_from=period_from,
        period_to=period_to,
        cash_inflow=inflow,
        cash_outflow=outflow,
        net_cash_change=inflow - outflow,
        ending_cash_balance=ending,
    )
