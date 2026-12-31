"use client";

import { useEffect, useState, type FormEvent } from "react";
import { AlertTriangle, FileDown, Loader2 } from "lucide-react";
import { simulateTax } from "@/lib/api";
import { downloadTextFile } from "@/lib/export-utils";
import { formatIdr } from "@/lib/format";
import type { TaxSimulateResponse, TaxpayerType } from "@/lib/types";

const MONTHS = [
  "Jan", "Feb", "Mar", "Apr", "Mei", "Jun", "Jul", "Agu", "Sep", "Okt", "Nov", "Des",
];

const DEFAULT_TURNOVERS = [
  40_000_000, 42_000_000, 45_000_000, 48_000_000, 50_000_000, 52_000_000,
  55_000_000, 50_000_000, 48_000_000, 46_000_000, 50_000_000, 60_000_000,
];

export default function SimulatorPage() {
  const [taxpayerType, setTaxpayerType] = useState<TaxpayerType>("OP");
  const [year, setYear] = useState(2026);
  const [turnovers, setTurnovers] = useState<number[]>(DEFAULT_TURNOVERS);
  const [pph22Credits, setPph22Credits] = useState<number[]>(Array(12).fill(0));
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<TaxSimulateResponse | null>(null);

  useEffect(() => {
    try {
      const savedT = sessionStorage.getItem("rekonpajak_turnovers");
      const savedP = sessionStorage.getItem("rekonpajak_pph22");
      if (savedT) {
        const parsed = JSON.parse(savedT) as number[];
        if (Array.isArray(parsed) && parsed.length === 12) setTurnovers(parsed);
      }
      if (savedP) {
        const parsed = JSON.parse(savedP) as number[];
        if (Array.isArray(parsed) && parsed.length === 12) setPph22Credits(parsed);
      }
    } catch {
      // Ignore storage errors
    }
  }, []);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);
    try {
      const data = await simulateTax({
        year,
        taxpayer_type: taxpayerType,
        monthly_turnovers: turnovers,
        pph22_withheld_monthly: pph22Credits,
      });
      setResult(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Gagal menjalankan simulasi pajak.");
    } finally {
      setLoading(false);
    }
  };

  const totalPreview = turnovers.reduce((a, b) => a + b, 0);
  const opProgressPct = Math.min(100, Math.round((totalPreview / 500_000_000) * 100));

  return (
    <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6">
      <div className="mb-8 max-w-3xl">
        <h1 className="text-3xl font-extrabold tracking-tight text-slate-900">
          Simulator PPh Final 0,5% &amp; Kredit PPh 22 Marketplace
        </h1>
        <p className="mt-2 text-sm text-slate-600 sm:text-base">
          Hitung ambang batas bebas pajak <strong>Rp 500 juta/tahun</strong> bagi Wajib Pajak Orang
          Pribadi (<strong>PP 55/2022 &amp; PP 20/2026</strong>) serta kredit potongan{" "}
          <strong>PPh 22 (PMK 37/2025)</strong>.
        </p>
      </div>

      <form
        onSubmit={(e) => void handleSubmit(e)}
        className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm"
      >
        <div className="flex flex-wrap items-center gap-4">
          <div className="flex gap-2">
            {(["OP", "BADAN"] as const).map((type) => (
              <button
                key={type}
                type="button"
                onClick={() => setTaxpayerType(type)}
                className={`rounded-xl px-4 py-2 text-sm font-semibold ${
                  taxpayerType === type
                    ? "bg-blue-700 text-white"
                    : "bg-slate-100 text-slate-700 hover:bg-slate-200"
                }`}
              >
                {type === "OP" ? "WP Orang Pribadi (Bebas Rp 500 jt)" : "WP Badan / CV / PT"}
              </button>
            ))}
          </div>

          <label className="flex items-center gap-2 text-sm font-semibold text-slate-700">
            Tahun Pajak
            <input
              type="number"
              min={2022}
              max={2035}
              value={year}
              onChange={(e) => setYear(Number(e.target.value) || 2026)}
              className="w-24 rounded-lg border border-slate-300 px-2.5 py-1.5 text-sm"
            />
          </label>
        </div>

        {taxpayerType === "OP" && (
          <div className="mt-5">
            <div className="flex justify-between text-xs font-semibold text-slate-600">
              <span>Progres Omzet vs Kuota Bebas Rp 500.000.000</span>
              <span>
                {formatIdr(totalPreview)} ({opProgressPct}%)
              </span>
            </div>
            <div className="mt-1.5 h-3 overflow-hidden rounded-full bg-slate-200">
              <div
                className={`h-full transition-all ${
                  totalPreview > 500_000_000 ? "bg-amber-500" : "bg-teal-600"
                }`}
                style={{ width: `${opProgressPct}%` }}
              />
            </div>
          </div>
        )}

        <div className="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {MONTHS.map((label, idx) => (
            <div key={label} className="rounded-xl border border-slate-200 bg-slate-50/70 p-3">
              <div className="text-xs font-bold text-slate-700">{label}</div>
              <label className="mt-1.5 block text-[11px] text-slate-500">Omzet Bruto (Rp)</label>
              <input
                type="number"
                min={0}
                value={turnovers[idx]}
                onChange={(e) => {
                  const next = [...turnovers];
                  next[idx] = Math.max(0, Math.round(Number(e.target.value) || 0));
                  setTurnovers(next);
                }}
                className="mt-0.5 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
              />
              <label className="mt-2 block text-[11px] text-slate-500">Kredit PPh 22 (Rp)</label>
              <input
                type="number"
                min={0}
                value={pph22Credits[idx]}
                onChange={(e) => {
                  const next = [...pph22Credits];
                  next[idx] = Math.max(0, Math.round(Number(e.target.value) || 0));
                  setPph22Credits(next);
                }}
                className="mt-0.5 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
              />
            </div>
          ))}
        </div>

        {error && (
          <div className="mt-4 flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-800">
            <AlertTriangle className="h-4 w-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        <button
          type="submit"
          disabled={loading}
          className="mt-6 inline-flex items-center gap-2 rounded-xl bg-blue-700 px-6 py-3 text-sm font-semibold text-white shadow-sm hover:bg-blue-800 disabled:opacity-60"
        >
          {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
          Hitung Simulasi PPh Final 0,5%
        </button>
      </form>

      {result && (
        <section className="mt-8 space-y-6" data-testid="tax-result">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
              <div className="text-xs font-semibold uppercase text-slate-500">Omzet Kena Pajak</div>
              <div className="mt-1 text-xl font-extrabold text-slate-900">
                {formatIdr(result.total_taxable_turnover)}
              </div>
              <div className="mt-1 text-xs text-slate-500">
                Bebas pajak: {formatIdr(result.total_exempt_turnover)}
              </div>
            </div>
            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
              <div className="text-xs font-semibold uppercase text-slate-500">PPh Final Bruto</div>
              <div className="mt-1 text-xl font-extrabold text-blue-700">
                {formatIdr(result.total_pph_final_gross)}
              </div>
              <div className="mt-1 text-xs text-slate-500">Kode Billing: {result.billing_code}</div>
            </div>
            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
              <div className="text-xs font-semibold uppercase text-slate-500">
                Kredit PPh 22 Dipotong
              </div>
              <div className="mt-1 text-xl font-extrabold text-teal-700">
                {formatIdr(result.total_pph22_credit)}
              </div>
            </div>
            <div className="rounded-2xl border border-blue-200 bg-blue-50 p-5 shadow-sm">
              <div className="text-xs font-semibold uppercase text-blue-700">Kurang Bayar Bersih</div>
              <div
                className="mt-1 text-xl font-extrabold text-blue-900"
                data-testid="net-tax-payable"
              >
                {formatIdr(result.total_net_tax_payable)}
              </div>
              {result.total_overpayment_credit > 0 && (
                <div className="mt-1 text-xs text-amber-800">
                  Lebih potong: {formatIdr(result.total_overpayment_credit)}
                </div>
              )}
            </div>
          </div>

          {result.exceeds_umkm_limit && (
            <div className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-900">
              Total omzet tahunan melampaui <strong>Rp 4,8 miliar</strong>. Pertimbangkan evaluasi
              kewajiban PKP dan pembukuan penuh bersama konsultan pajak.
            </div>
          )}

          {result.exemption_letter_draft && (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-teal-200 bg-teal-50 p-4">
              <p className="text-sm text-teal-900">
                Omzet Anda masih ≤ <strong>Rp 500 juta</strong>. Unduh draf{" "}
                <strong>Surat Pernyataan Bebas Potong PPh 22</strong> untuk diunggah ke marketplace.
              </p>
              <button
                type="button"
                onClick={() =>
                  downloadTextFile(
                    `surat-pernyataan-omzet-500jt-${result.year}.txt`,
                    result.exemption_letter_draft || "",
                  )
                }
                className="inline-flex items-center gap-2 rounded-xl bg-teal-700 px-4 py-2 text-xs font-semibold text-white hover:bg-teal-800"
              >
                <FileDown className="h-4 w-4" />
                Unduh Draf Surat
              </button>
            </div>
          )}

          <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white shadow-sm">
            <table className="w-full text-left text-xs sm:text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 uppercase text-slate-600">
                <tr>
                  <th className="px-4 py-3">Bulan</th>
                  <th className="px-4 py-3 text-right">Omzet</th>
                  <th className="px-4 py-3 text-right">Kumulatif</th>
                  <th className="px-4 py-3 text-right">Bebas Pajak</th>
                  <th className="px-4 py-3 text-right">Kena Pajak</th>
                  <th className="px-4 py-3 text-right">PPh 0,5%</th>
                  <th className="px-4 py-3 text-right">Setor Bersih</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {result.months.map((m) => (
                  <tr key={m.month}>
                    <td className="px-4 py-2 font-medium text-slate-900">{m.month_name}</td>
                    <td className="px-4 py-2 text-right">{formatIdr(m.monthly_turnover)}</td>
                    <td className="px-4 py-2 text-right">{formatIdr(m.cumulative_turnover)}</td>
                    <td className="px-4 py-2 text-right text-teal-700">
                      {formatIdr(m.exempt_portion)}
                    </td>
                    <td className="px-4 py-2 text-right">{formatIdr(m.taxable_portion)}</td>
                    <td className="px-4 py-2 text-right font-semibold text-blue-700">
                      {formatIdr(m.pph_final_gross)}
                    </td>
                    <td className="px-4 py-2 text-right font-semibold">
                      {formatIdr(m.net_tax_payable)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="text-xs text-slate-500">{result.disclaimer}</p>
        </section>
      )}
    </div>
  );
}
