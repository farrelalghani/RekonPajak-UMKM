"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import { AlertTriangle, BookOpen, Plus, RotateCcw, Trash2 } from "lucide-react";
import {
  createJournal,
  getCashFlow,
  getProfitLoss,
  getTrialBalance,
  listAccounts,
  listJournals,
  reverseJournal,
} from "@/lib/api";
import { formatIdr } from "@/lib/format";
import type {
  AccountItem,
  CashFlowResponse,
  JournalItem,
  ProfitLossResponse,
  TrialBalanceResponse,
} from "@/lib/types";

interface DraftLine {
  account_id: string;
  debit: number;
  credit: number;
}

export default function LedgerPage() {
  const [accounts, setAccounts] = useState<AccountItem[]>([]);
  const [journals, setJournals] = useState<JournalItem[]>([]);
  const [trialBalance, setTrialBalance] = useState<TrialBalanceResponse | null>(null);
  const [profitLoss, setProfitLoss] = useState<ProfitLossResponse | null>(null);
  const [cashFlow, setCashFlow] = useState<CashFlowResponse | null>(null);
  const [activeTab, setActiveTab] = useState<"pl" | "cf" | "tb">("pl");

  const [entryDate, setEntryDate] = useState("2026-03-15");
  const [description, setDescription] = useState("");
  const [lines, setLines] = useState<DraftLine[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const loadAll = useCallback(async () => {
    try {
      const [accData, jData, tbData, plData, cfData] = await Promise.all([
        listAccounts(),
        listJournals(),
        getTrialBalance(),
        getProfitLoss("2026-01-01", "2026-12-31"),
        getCashFlow("2026-01-01", "2026-12-31"),
      ]);
      setAccounts(accData);
      setJournals(jData);
      setTrialBalance(tbData);
      setProfitLoss(plData);
      setCashFlow(cfData);
      setLines((prev) => {
        if (prev.length >= 2 || accData.length < 2) return prev;
        const bank = accData.find((a) => a.code === "102") || accData[0];
        const rev = accData.find((a) => a.code === "401") || accData[1];
        return [
          { account_id: bank.id, debit: 1_000_000, credit: 0 },
          { account_id: rev.id, debit: 0, credit: 1_000_000 },
        ];
      });
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Gagal memuat data buku besar. Pastikan backend FastAPI berjalan.",
      );
    }
  }, []);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const totalDebit = lines.reduce((sum, l) => sum + (Number(l.debit) || 0), 0);
  const totalCredit = lines.reduce((sum, l) => sum + (Number(l.credit) || 0), 0);
  const isBalanced = totalDebit > 0 && totalDebit === totalCredit;

  const handleSubmitJournal = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!isBalanced) {
      setError("Total Debit dan Kredit wajib sama (seimbang) sebelum jurnal disimpan.");
      return;
    }
    setSubmitting(true);
    try {
      await createJournal({
        entry_date: entryDate,
        description,
        lines: lines.map((ln) => ({
          account_id: ln.account_id,
          debit: Math.max(0, Math.round(ln.debit)),
          credit: Math.max(0, Math.round(ln.credit)),
        })),
      });
      setDescription("");
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Gagal menyimpan jurnal.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleReverse = async (journalId: string) => {
    setError(null);
    try {
      await reverseJournal(journalId);
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Gagal membuat jurnal pembalik.");
    }
  };

  const reversedIds = new Set(journals.map((j) => j.reversed_of_id).filter(Boolean));

  return (
    <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6">
      <div className="mb-8 max-w-3xl">
        <div className="inline-flex items-center gap-2 rounded-full border border-blue-200 bg-blue-50 px-3 py-1 text-xs font-semibold text-blue-800">
          <BookOpen className="h-3.5 w-3.5" aria-hidden="true" />
          Double-Entry Ledger • Immutable (Tanpa Hard-Delete)
        </div>
        <h1 className="mt-3 text-3xl font-extrabold tracking-tight text-slate-900">
          Mini-ERP Pembukuan SAK EMKM
        </h1>
        <p className="mt-2 text-sm text-slate-600 sm:text-base">
          Setiap transaksi wajib seimbang (<strong>Debit = Kredit</strong>). Koreksi kesalahan
          dilakukan melalui <strong>Jurnal Pembalik</strong> untuk menjaga integritas audit trail.
        </p>
      </div>

      {error && (
        <div className="mb-6 flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 p-3.5 text-sm text-rose-800">
          <AlertTriangle className="h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      <div className="grid gap-8 lg:grid-cols-[1.1fr_1fr]">
        <form
          onSubmit={(e) => void handleSubmitJournal(e)}
          className="space-y-4 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm"
        >
          <h2 className="text-lg font-bold text-slate-900">Catat Jurnal Baru</h2>

          <div className="grid gap-3 sm:grid-cols-[160px_1fr]">
            <div>
              <label htmlFor="entry-date" className="block text-xs font-semibold text-slate-700">
                Tanggal
              </label>
              <input
                id="entry-date"
                type="date"
                required
                value={entryDate}
                onChange={(e) => setEntryDate(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label htmlFor="entry-desc" className="block text-xs font-semibold text-slate-700">
                Deskripsi Transaksi
              </label>
              <input
                id="entry-desc"
                type="text"
                required
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Contoh: Settlement Shopee Maret 2026"
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
          </div>

          <div className="space-y-2">
            {lines.map((line, idx) => (
              <div
                key={idx}
                className="grid grid-cols-[1fr_110px_110px_36px] items-center gap-2 rounded-xl bg-slate-50 p-2"
              >
                <select
                  value={line.account_id}
                  onChange={(e) => {
                    const next = [...lines];
                    next[idx] = { ...next[idx], account_id: e.target.value };
                    setLines(next);
                  }}
                  className="rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-xs"
                >
                  {accounts.map((acc) => (
                    <option key={acc.id} value={acc.id}>
                      {acc.code} - {acc.name}
                    </option>
                  ))}
                </select>
                <input
                  type="number"
                  min={0}
                  placeholder="Debit"
                  value={line.debit}
                  onChange={(e) => {
                    const next = [...lines];
                    next[idx] = {
                      ...next[idx],
                      debit: Math.max(0, Number(e.target.value) || 0),
                      credit: Number(e.target.value) > 0 ? 0 : next[idx].credit,
                    };
                    setLines(next);
                  }}
                  className="rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-right text-xs"
                />
                <input
                  type="number"
                  min={0}
                  placeholder="Kredit"
                  value={line.credit}
                  onChange={(e) => {
                    const next = [...lines];
                    next[idx] = {
                      ...next[idx],
                      credit: Math.max(0, Number(e.target.value) || 0),
                      debit: Number(e.target.value) > 0 ? 0 : next[idx].debit,
                    };
                    setLines(next);
                  }}
                  className="rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-right text-xs"
                />
                <button
                  type="button"
                  disabled={lines.length <= 2}
                  onClick={() => setLines(lines.filter((_, i) => i !== idx))}
                  className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-500 hover:bg-rose-50 hover:text-rose-700 disabled:opacity-30"
                  aria-label="Hapus baris"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            ))}
          </div>

          <button
            type="button"
            onClick={() => {
              if (accounts[0]) {
                setLines([...lines, { account_id: accounts[0].id, debit: 0, credit: 0 }]);
              }
            }}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-blue-700 hover:underline"
          >
            <Plus className="h-3.5 w-3.5" />
            Tambah Baris Akun
          </button>

          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs font-semibold">
            <span>Debit: {formatIdr(totalDebit)}</span>
            <span>Kredit: {formatIdr(totalCredit)}</span>
            <span className={isBalanced ? "text-teal-700" : "text-rose-700"}>
              {isBalanced ? "SEIMBANG ✓" : "BELUM SEIMBANG"}
            </span>
          </div>

          <button
            type="submit"
            disabled={submitting || !isBalanced}
            className="w-full rounded-xl bg-blue-700 px-5 py-2.5 text-sm font-semibold text-white hover:bg-blue-800 disabled:opacity-50"
          >
            {submitting ? "Menyimpan..." : "Posting Jurnal Double-Entry"}
          </button>
        </form>

        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <div className="mb-4 flex gap-2">
            {(
              [
                ["pl", "Laba Rugi"],
                ["cf", "Arus Kas"],
                ["tb", "Neraca Saldo"],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setActiveTab(key)}
                className={`rounded-lg px-3 py-1.5 text-xs font-semibold ${
                  activeTab === key
                    ? "bg-blue-700 text-white"
                    : "bg-slate-100 text-slate-700 hover:bg-slate-200"
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          {activeTab === "pl" && profitLoss && (
            <div className="space-y-3 text-sm" data-testid="profit-loss-panel">
              <div className="flex justify-between border-b border-slate-100 pb-2">
                <span className="text-slate-600">Total Pendapatan</span>
                <span className="font-bold text-teal-700">
                  {formatIdr(profitLoss.total_revenue)}
                </span>
              </div>
              <div className="flex justify-between border-b border-slate-100 pb-2">
                <span className="text-slate-600">Total Beban</span>
                <span className="font-bold text-rose-700">
                  {formatIdr(profitLoss.total_expense)}
                </span>
              </div>
              <div className="flex justify-between rounded-xl bg-blue-50 p-3 font-extrabold text-blue-900">
                <span>Laba / (Rugi) Bersih</span>
                <span>{formatIdr(profitLoss.net_profit)}</span>
              </div>
            </div>
          )}

          {activeTab === "cf" && cashFlow && (
            <div className="space-y-3 text-sm">
              <div className="flex justify-between border-b border-slate-100 pb-2">
                <span className="text-slate-600">Kas Masuk (101/102)</span>
                <span className="font-bold text-teal-700">{formatIdr(cashFlow.cash_inflow)}</span>
              </div>
              <div className="flex justify-between border-b border-slate-100 pb-2">
                <span className="text-slate-600">Kas Keluar (101/102)</span>
                <span className="font-bold text-rose-700">{formatIdr(cashFlow.cash_outflow)}</span>
              </div>
              <div className="flex justify-between rounded-xl bg-blue-50 p-3 font-extrabold text-blue-900">
                <span>Saldo Kas Akhir</span>
                <span>{formatIdr(cashFlow.ending_cash_balance)}</span>
              </div>
            </div>
          )}

          {activeTab === "tb" && trialBalance && (
            <div className="max-h-72 overflow-y-auto text-xs">
              <table className="w-full text-left">
                <thead className="border-b border-slate-200 text-slate-500">
                  <tr>
                    <th className="py-1.5">Akun</th>
                    <th className="py-1.5 text-right">Debit</th>
                    <th className="py-1.5 text-right">Kredit</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {trialBalance.rows.map((r) => (
                    <tr key={r.account_code}>
                      <td className="py-1.5">
                        {r.account_code} {r.account_name}
                      </td>
                      <td className="py-1.5 text-right">{formatIdr(r.debit_total)}</td>
                      <td className="py-1.5 text-right">{formatIdr(r.credit_total)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <div className="mt-2 flex justify-between border-t border-slate-200 pt-2 font-bold">
                <span>Total ({trialBalance.is_balanced ? "Seimbang" : "Selisih"})</span>
                <span>
                  {formatIdr(trialBalance.total_debit)} / {formatIdr(trialBalance.total_credit)}
                </span>
              </div>
            </div>
          )}
        </div>
      </div>

      <section className="mt-8 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <h2 className="mb-4 text-lg font-bold text-slate-900">
          Riwayat Jurnal Immutable ({journals.length})
        </h2>
        {journals.length === 0 ? (
          <p className="text-sm text-slate-500">Belum ada jurnal tercatat pada workspace ini.</p>
        ) : (
          <div className="space-y-3">
            {journals.map((j) => {
              const alreadyReversed = reversedIds.has(j.id) || j.reversed_of_id !== null;
              return (
                <div
                  key={j.id}
                  className="rounded-xl border border-slate-200 bg-slate-50/70 p-4"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <span className="mr-2 rounded bg-slate-200 px-2 py-0.5 text-xs font-semibold text-slate-700">
                        {j.entry_date}
                      </span>
                      <span className="font-semibold text-slate-900">{j.description}</span>
                    </div>
                    {!alreadyReversed && (
                      <button
                        type="button"
                        onClick={() => void handleReverse(j.id)}
                        className="inline-flex items-center gap-1 rounded-lg border border-amber-300 bg-amber-50 px-2.5 py-1 text-xs font-semibold text-amber-900 hover:bg-amber-100"
                      >
                        <RotateCcw className="h-3.5 w-3.5" />
                        Jurnal Pembalik
                      </button>
                    )}
                  </div>
                  <div className="mt-2 grid gap-1 text-xs text-slate-600 sm:grid-cols-2">
                    {j.lines.map((ln, i) => (
                      <div key={ln.id || i} className="flex justify-between pr-4">
                        <span>
                          {ln.account_code} {ln.account_name}
                        </span>
                        <span className="font-medium">
                          {ln.debit > 0 ? `Dr ${formatIdr(ln.debit)}` : `Cr ${formatIdr(ln.credit)}`}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
