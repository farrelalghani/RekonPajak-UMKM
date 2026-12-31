"""ACID Double-Entry Ledger repository with Neon PostgreSQL & in-memory fallback."""

import uuid
from datetime import date

from sqlalchemy import select

from app.db.database import get_session_factory
from app.db.models import Account, JournalEntry, LedgerLine
from app.services.ledger_engine import (
    DEFAULT_COA,
    AccountRecord,
    AccountType,
    JournalRecord,
    LedgerLineInput,
    LedgerLineRecord,
    LedgerValidationError,
    build_reversal_lines,
    validate_journal_lines,
)


class LedgerRepository:
    """Manages Chart of Accounts, immutable journal entries, and reversals per workspace."""

    def __init__(self) -> None:
        self._mem_accounts: dict[uuid.UUID, list[AccountRecord]] = {}
        self._mem_journals: dict[uuid.UUID, list[JournalRecord]] = {}
        self._mem_idempotency: dict[str, JournalRecord] = {}

    def reset_memory(self) -> None:
        self._mem_accounts.clear()
        self._mem_journals.clear()
        self._mem_idempotency.clear()

    def _ensure_mem_coa(self, user_id: uuid.UUID) -> list[AccountRecord]:
        if user_id not in self._mem_accounts:
            self._mem_accounts[user_id] = [
                AccountRecord(
                    id=uuid.uuid5(user_id, f"coa:{code}"),
                    user_id=user_id,
                    code=code,
                    name=name,
                    type=acc_type,
                )
                for code, name, acc_type in DEFAULT_COA
            ]
        return self._mem_accounts[user_id]

    async def list_accounts(self, user_id: uuid.UUID) -> list[AccountRecord]:
        factory = get_session_factory()
        if factory is None:
            return sorted(self._ensure_mem_coa(user_id), key=lambda a: a.code)

        async with factory() as session:
            result = await session.execute(
                select(Account).where(Account.user_id == user_id).order_by(Account.code)
            )
            rows = list(result.scalars().all())
            if not rows:
                for code, name, acc_type in DEFAULT_COA:
                    acc = Account(user_id=user_id, code=code, name=name, type=acc_type)
                    session.add(acc)
                    rows.append(acc)
                await session.commit()
            return [
                AccountRecord(
                    id=a.id,
                    user_id=a.user_id,
                    code=a.code,
                    name=a.name,
                    type=a.type,  # type: ignore[arg-type]
                )
                for a in rows
            ]

    async def create_account(
        self,
        *,
        user_id: uuid.UUID,
        code: str,
        name: str,
        acc_type: AccountType,
    ) -> AccountRecord:
        clean_code = code.strip()
        clean_name = name.strip()
        accounts = await self.list_accounts(user_id)
        if any(a.code == clean_code for a in accounts):
            raise LedgerValidationError(f"Kode akun '{clean_code}' sudah terdaftar.")

        factory = get_session_factory()
        if factory is None:
            record = AccountRecord(
                id=uuid.uuid4(),
                user_id=user_id,
                code=clean_code,
                name=clean_name,
                type=acc_type,
            )
            self._mem_accounts[user_id].append(record)
            return record

        async with factory() as session:
            acc = Account(user_id=user_id, code=clean_code, name=clean_name, type=acc_type)
            session.add(acc)
            await session.commit()
            await session.refresh(acc)
            return AccountRecord(
                id=acc.id,
                user_id=acc.user_id,
                code=acc.code,
                name=acc.name,
                type=acc.type,  # type: ignore[arg-type]
            )

    async def list_journals(self, user_id: uuid.UUID) -> list[JournalRecord]:
        accounts = await self.list_accounts(user_id)
        acc_map = {acc.id: acc for acc in accounts}
        factory = get_session_factory()
        if factory is None:
            return list(self._mem_journals.get(user_id, []))

        async with factory() as session:
            res = await session.execute(
                select(JournalEntry)
                .where(JournalEntry.user_id == user_id)
                .order_by(JournalEntry.entry_date.desc(), JournalEntry.created_at.desc())
            )
            entries = res.scalars().all()
            output: list[JournalRecord] = []
            for entry in entries:
                lines = [
                    LedgerLineRecord(
                        id=line.id,
                        account_id=line.account_id,
                        account_code=acc_map[line.account_id].code,
                        account_name=acc_map[line.account_id].name,
                        debit=int(line.debit),
                        credit=int(line.credit),
                    )
                    for line in entry.lines
                    if line.account_id in acc_map
                ]
                output.append(
                    JournalRecord(
                        id=entry.id,
                        user_id=entry.user_id,
                        idempotency_key=entry.idempotency_key,
                        entry_date=entry.entry_date,
                        description=entry.description,
                        reversed_of_id=entry.reversed_of_id,
                        lines=lines,
                    )
                )
            return output

    async def create_journal(
        self,
        *,
        user_id: uuid.UUID,
        entry_date: date,
        description: str,
        lines: list[LedgerLineInput],
        idempotency_key: str | None = None,
        reversed_of_id: uuid.UUID | None = None,
    ) -> tuple[JournalRecord, bool]:
        """Persist balanced journal atomically; returns (record, was_deduplicated)."""
        accounts = await self.list_accounts(user_id)
        acc_map = {acc.id: acc for acc in accounts}
        validate_journal_lines(lines, set(acc_map.keys()))

        factory = get_session_factory()
        if factory is None:
            if idempotency_key and idempotency_key in self._mem_idempotency:
                return self._mem_idempotency[idempotency_key], True
            record_lines = [
                LedgerLineRecord(
                    id=uuid.uuid4(),
                    account_id=line.account_id,
                    account_code=acc_map[line.account_id].code,
                    account_name=acc_map[line.account_id].name,
                    debit=int(line.debit),
                    credit=int(line.credit),
                )
                for line in lines
            ]
            record = JournalRecord(
                id=uuid.uuid4(),
                user_id=user_id,
                idempotency_key=idempotency_key,
                entry_date=entry_date,
                description=description.strip(),
                reversed_of_id=reversed_of_id,
                lines=record_lines,
            )
            self._mem_journals.setdefault(user_id, []).insert(0, record)
            if idempotency_key:
                self._mem_idempotency[idempotency_key] = record
            return record, False

        async with factory() as session:
            if idempotency_key:
                existing_res = await session.execute(
                    select(JournalEntry).where(JournalEntry.idempotency_key == idempotency_key)
                )
                existing = existing_res.scalar_one_or_none()
                if existing is not None:
                    return (
                        JournalRecord(
                            id=existing.id,
                            user_id=existing.user_id,
                            idempotency_key=existing.idempotency_key,
                            entry_date=existing.entry_date,
                            description=existing.description,
                            reversed_of_id=existing.reversed_of_id,
                            lines=[
                                LedgerLineRecord(
                                    id=ln.id,
                                    account_id=ln.account_id,
                                    account_code=acc_map[ln.account_id].code,
                                    account_name=acc_map[ln.account_id].name,
                                    debit=int(ln.debit),
                                    credit=int(ln.credit),
                                )
                                for ln in existing.lines
                            ],
                        ),
                        True,
                    )

            entry = JournalEntry(
                user_id=user_id,
                idempotency_key=idempotency_key,
                entry_date=entry_date,
                description=description.strip(),
                reversed_of_id=reversed_of_id,
            )
            session.add(entry)
            await session.flush()

            created_lines: list[LedgerLineRecord] = []
            for ln in lines:
                row = LedgerLine(
                    journal_entry_id=entry.id,
                    account_id=ln.account_id,
                    debit=int(ln.debit),
                    credit=int(ln.credit),
                )
                session.add(row)
                await session.flush()
                created_lines.append(
                    LedgerLineRecord(
                        id=row.id,
                        account_id=ln.account_id,
                        account_code=acc_map[ln.account_id].code,
                        account_name=acc_map[ln.account_id].name,
                        debit=int(ln.debit),
                        credit=int(ln.credit),
                    )
                )
            await session.commit()
            return (
                JournalRecord(
                    id=entry.id,
                    user_id=entry.user_id,
                    idempotency_key=entry.idempotency_key,
                    entry_date=entry.entry_date,
                    description=entry.description,
                    reversed_of_id=entry.reversed_of_id,
                    lines=created_lines,
                ),
                False,
            )

    async def reverse_journal(
        self,
        *,
        user_id: uuid.UUID,
        journal_id: uuid.UUID,
        reversal_date: date,
    ) -> JournalRecord:
        """Create an immutable counter-journal reversing an existing journal entry."""
        journals = await self.list_journals(user_id)
        original = next((j for j in journals if j.id == journal_id), None)
        if original is None:
            raise LedgerValidationError("Jurnal tidak ditemukan di workspace ini.")
        if original.reversed_of_id is not None:
            raise LedgerValidationError("Jurnal pembalik tidak dapat dibalik ulang.")
        if any(j.reversed_of_id == journal_id for j in journals):
            raise LedgerValidationError("Jurnal ini sudah pernah dibalik sebelumnya.")

        reversal_lines = build_reversal_lines(original)
        record, _ = await self.create_journal(
            user_id=user_id,
            entry_date=reversal_date,
            description=f"[PEMBALIK] {original.description}",
            lines=reversal_lines,
            idempotency_key=f"reverse:{journal_id}",
            reversed_of_id=journal_id,
        )
        return record


ledger_repo = LedgerRepository()
