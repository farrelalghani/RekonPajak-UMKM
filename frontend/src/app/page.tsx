"use client";

import { useState, type ChangeEvent } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowRight,
  FileDown,
  FileSpreadsheet,
  Lock,
  Share2,
  UploadCloud,
} from "lucide-react";
import { exportReconciliationXlsx } from "@/lib/export-utils";
import { formatIdr } from "@/lib/format";
import { buildSampleReconciliation, parseMarketplaceFile } from "@/lib/marketplace-parser";
import type { MarketplaceSource, ReconciliationSummary } from "@/lib/types";

const MARKETPLACE_LABELS: Record<MarketplaceSource, string> = {
  shopee: "Shopee",
  tiktok: "TikTok Shop",
  tokopedia: "Tokopedia",
};

export default function HomePage() {
  const [marketplace, setMarketplace] = useState<MarketplaceSource>("shopee");
  const [summary, setSummary] = useState<ReconciliationSummary | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const persistForSimulator = (data: ReconciliationSummary) => {
    try {
      sessionStorage.setItem(
        "rekonpajak_turnovers",
        JSON.stringify(data.months.map((m) => m.grossTurnover)),
      );
      sessionStorage.setItem(
        "rekonpajak_pph22",
        JSON.stringify(data.months.map((m) => m.pph22Estimated)),
      );
    } catch {
      // Ignore storage quota errors
    }
  };

  const handleFileChange = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setBusy(true);
    setError(null);
    try {
      const parsed = await parseMarketplaceFile(file, marketplace);
      setSummary(parsed);
      persistForSimulator(parsed);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Gagal membaca file CSV/Excel.");
    } finally {
      setBusy(false);
    }
  };

  const handleLoadSample = (source: MarketplaceSource) => {
    setMarketplace(source);
    setError(null);
    const sample = buildSampleReconciliation(source);
    setSummary(sample);
    persistForSimulator(sample);
  };

  const waHref = summary
    ? `https://wa.me/?text=${encodeURIComponent(
        `Rekap ${MARKETPLACE_LABELS[summary.marketplace]}: Omzet Bruto ${formatIdr(summary.grossTurnover)}, Potongan ${formatIdr(summary.platformFees + summary.adSpend + summary.returnsTotal)}, Dana Cair ${formatIdr(summary.netSettlement)}. Dihitung lokal via RekonPajak UMKM (0 byte upload).`,
      )}`
    : "#";

  return (
    <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6">
      <div className="mx-auto max-w-3xl text-center">
        <div className="inline-flex items-center gap-2 rounded-full border border-blue-200 bg-blue-50 px-3.5 py-1 text-xs font-semibold text-blue-800">
          <Lock className="h-3.5 w-3.5" aria-hidden="true" />
          Privacy-First • 0 Byte Data Penjualan Dikirim ke Server
        </div>

        <h1 className="mt-4 text-3xl font-extrabold tracking-tight text-slate-900 sm:text-5xl">
          Rekonsiliasi Omzet <span className="text-blue-700">Shopee, TikTok & Tokopedia</span>{" "}
          dalam Hitungan Detik
        </h1>
        <p className="mt-3 text-base leading-relaxed text-slate-600">
          Pisahkan <strong>omzet bruto kena pajak</strong> dari potongan admin, iklan, retur, dan
          dana cair bersih — siap untuk pelaporan <strong>SPT Tahunan Coretax</strong>.
        </p>
      </div>

      <div className="mx-auto mt-8 max-w-4xl rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex gap-2">
            {(["shopee", "tiktok", "tokopedia"] as const).map((src) => (
              <button
                key={src}
                type="button"
                onClick={() => setMarketplace(src)}
                className={`rounded-xl px-4 py-2 text-sm font-semibold transition-colors ${
                  marketplace === src
                    ? "bg-blue-700 text-white"
                    : "bg-slate-100 text-slate-700 hover:bg-slate-200"
                }`}
              >
                {MARKETPLACE_LABELS[src]}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => handleLoadSample(marketplace)}
            className="inline-flex items-center gap-1.5 rounded-xl border border-blue-300 bg-blue-50 px-3.5 py-2 text-xs font-semibold text-blue-800 hover:bg-blue-100"
          >
            <FileSpreadsheet className="h-4 w-4" aria-hidden="true" />
            Muat Data Contoh ({MARKETPLACE_LABELS[marketplace]})
          </button>
        </div>

        <label
          htmlFor="marketplace-file"
          className="mt-5 flex cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed border-slate-300 bg-slate-50 p-8 text-center transition-colors hover:border-blue-500 hover:bg-blue-50/40"
        >
          <UploadCloud className="h-10 w-10 text-blue-600" aria-hidden="true" />
          <span className="mt-2 text-sm font-semibold text-slate-800">
            {busy
              ? "Memproses file secara lokal..."
              : `Pilih file ekspor CSV / XLSX ${MARKETPLACE_LABELS[marketplace]}`}
          </span>
          <span className="mt-1 text-xs text-slate-500">
            File hanya dibaca di memori browser menggunakan SheetJS (tidak pernah diunggah).
          </span>
          <input
            id="marketplace-file"
            type="file"
            accept=".csv,.xlsx,.xls"
            onChange={(e) => void handleFileChange(e)}
            className="sr-only"
          />
        </label>

        {error && (
          <div className="mt-4 flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-800">
            <AlertTriangle className="h-4 w-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}
      </div>

      {summary && (
        <section className="mx-auto mt-8 max-w-6xl space-y-6" data-testid="reconciliation-result">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
              <div className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                Omzet Bruto (Dasar Pajak)
              </div>
              <div
                className="mt-1.5 text-2xl font-extrabold text-slate-900"
                data-testid="gross-turnover"
              >
                {formatIdr(summary.grossTurnover)}
              </div>
              <div className="mt-1 text-xs text-slate-500">{summary.rowCount} baris transaksi</div>
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
              <div className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                Total Potongan &amp; Retur
              </div>
              <div className="mt-1.5 text-2xl font-extrabold text-rose-700">
                {formatIdr(summary.platformFees + summary.adSpend + summary.returnsTotal)}
              </div>
              <div className="mt-1 text-xs text-slate-500">
                Admin: {formatIdr(summary.platformFees)}
              </div>
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
              <div className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                Dana Cair Bersih
              </div>
              <div
                className="mt-1.5 text-2xl font-extrabold text-teal-700"
                data-testid="net-settlement"
              >
                {formatIdr(summary.netSettlement)}
              </div>
              <div className="mt-1 text-xs text-slate-500">
                Selisih bukan omzet bebas pajak
              </div>
            </div>

            <div className="rounded-2xl border border-blue-200 bg-blue-50/70 p-5 shadow-sm">
              <div className="text-xs font-semibold uppercase tracking-wider text-blue-700">
                Est. PPh Final 0,5%
              </div>
              <div className="mt-1.5 text-2xl font-extrabold text-blue-900">
                {formatIdr(summary.estimatedPphFinalGross)}
              </div>
              <div className="mt-1 text-xs text-blue-800">
                Belum dikurangi kuota bebas Rp 500 jt (OP)
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => exportReconciliationXlsx(summary)}
                className="inline-flex items-center gap-2 rounded-xl bg-blue-700 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-800"
              >
                <FileDown className="h-4 w-4" />
                Unduh Rekap Excel (.xlsx)
              </button>
              <a
                href={waHref}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 rounded-xl border border-emerald-300 bg-emerald-50 px-4 py-2 text-sm font-semibold text-emerald-800 hover:bg-emerald-100"
              >
                <Share2 className="h-4 w-4" />
                Bagikan WA
              </a>
            </div>
            <Link
              href="/simulator/"
              className="inline-flex items-center gap-2 rounded-xl border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-800 hover:bg-slate-50"
            >
              Kirim ke Simulator PPh 0,5%
              <ArrowRight className="h-4 w-4" />
            </Link>
          </div>

          <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white shadow-sm">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase text-slate-600">
                <tr>
                  <th className="px-4 py-3">Bulan</th>
                  <th className="px-4 py-3 text-right">Omzet Bruto</th>
                  <th className="px-4 py-3 text-right">Potongan Admin</th>
                  <th className="px-4 py-3 text-right">Iklan &amp; Retur</th>
                  <th className="px-4 py-3 text-right">Dana Cair</th>
                  <th className="px-4 py-3 text-right">Est. PPh 22 (0,5%)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {summary.months.map((m) => (
                  <tr key={m.month} className="hover:bg-slate-50">
                    <td className="px-4 py-2.5 font-medium text-slate-900">{m.monthLabel}</td>
                    <td className="px-4 py-2.5 text-right">{formatIdr(m.grossTurnover)}</td>
                    <td className="px-4 py-2.5 text-right text-rose-700">
                      {formatIdr(m.platformFees)}
                    </td>
                    <td className="px-4 py-2.5 text-right text-amber-700">
                      {formatIdr(m.adSpend + m.returnsTotal)}
                    </td>
                    <td className="px-4 py-2.5 text-right font-semibold text-teal-700">
                      {formatIdr(m.netSettlement)}
                    </td>
                    <td className="px-4 py-2.5 text-right text-blue-700">
                      {formatIdr(m.pph22Estimated)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </div>
  );
}
